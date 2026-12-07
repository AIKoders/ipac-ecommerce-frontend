/**
 * The browser side of the shopper's session: the access token lives here, in
 * memory only, and is renewed through `/api/auth/refresh` (the refresh token
 * is an httpOnly cookie this code never sees).
 *
 * Kart refresh tokens are single use with no grace window, so two refreshes in
 * flight revoke the whole sign-in. Hence:
 * - one shared promise per tab (single-flight);
 * - `navigator.locks` across tabs, with a re-check after the lock is won
 *   (browsers without it, Safari < 15.4, get the in-tab flight only: a known,
 *   accepted risk);
 * - `keepalive` so a refresh survives the page unloading;
 * - a non-secret `ipac_signed_in` cookie as a hint: no hint, no refresh call.
 *
 * A refresh ends in one of three ways (`RefreshResult`). Only a 401 from the
 * route means the sign-in is over; a 5xx, a 429, a stall or a network failure
 * is `unavailable`: the hint stays, no tab is told to sign out, and the caller
 * gets an `unavailable` ApiError to retry later.
 *
 * Tabs tell each other about new tokens and sign-outs on a BroadcastChannel.
 * Wiring that into the stores (`boot.ts`) is a later phase.
 */

import { parseRetryAfter, unavailableError } from './errors';

export type RefreshResult = { kind: 'token'; token: string } | { kind: 'signedOut' } | { kind: 'unavailable'; retryAfter: number | null };

/** A token is renewed this long before it expires, so a request never leaves with one about to die. */
const SKEW_MS = 30_000;
/** A stalled refresh is an outage, not a reason to hold every request forever. */
const REFRESH_TIMEOUT_MS = 15_000;
const HINT = /(?:^|;\s*)ipac_signed_in=1(?:;|$)/;

interface Token {
  value: string;
  exp: number;
}

export interface SessionChannel {
  postMessage(data: unknown): void;
  addEventListener(type: 'message', handler: (event: { data: unknown }) => void): void;
}

export interface SessionLocks {
  request<T>(name: string, callback: () => Promise<T>): Promise<T>;
}

export interface SessionDeps {
  fetch?: typeof globalThis.fetch;
  now?: () => number;
  hasHint?: () => boolean;
  /** `null` forces the in-tab fallback. */
  locks?: SessionLocks | null;
  /** `null` disables cross-tab messages. */
  channel?: SessionChannel | null;
}

export interface Session {
  /** The live access token, refreshing when needed; null when signed out. Throws an `unavailable` ApiError when the refresh could not be done. */
  accessToken(): Promise<string | null>;
  /** Gets a token other than `refused`, the one a 401 just rejected, rotating on the server if need be. */
  forceRefresh(refused: string): Promise<RefreshResult>;
  /** Stores a token the server just issued (sign-in). */
  setToken(value: string, expiresInSeconds: number): void;
  /** Forgets the token and tells the other tabs. */
  clear(): void;
  /** Whether the hint cookie says there is a session to restore. */
  signedIn(): boolean;
}

function defaultHasHint(): boolean {
  return typeof document !== 'undefined' && HINT.test(document.cookie);
}

function defaultLocks(): SessionLocks | null {
  return typeof navigator !== 'undefined' && navigator.locks ? (navigator.locks as unknown as SessionLocks) : null;
}

function defaultChannel(): SessionChannel | null {
  return typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('ipac-auth') : null;
}

const isToken = (value: unknown): value is Token =>
  typeof value === 'object' && value !== null && typeof (value as Token).value === 'string' && typeof (value as Token).exp === 'number';

export function createSession(deps: SessionDeps = {}): Session {
  const doFetch = deps.fetch ?? ((input, init) => globalThis.fetch(input, init));
  const now = deps.now ?? Date.now;
  const hasHint = deps.hasHint ?? defaultHasHint;
  const locks = deps.locks === undefined ? defaultLocks() : deps.locks;
  const channel = deps.channel === undefined ? defaultChannel() : deps.channel;

  let token: Token | null = null;
  let inFlight: Promise<RefreshResult> | null = null;

  const fresh = (candidate: Token | null): candidate is Token => candidate !== null && candidate.exp - SKEW_MS > now();

  channel?.addEventListener('message', (event) => {
    const message = event.data as { type?: string; token?: unknown } | null;
    if (message?.type === 'token' && isToken(message.token)) token = message.token;
    if (message?.type === 'signed-out') token = null;
  });

  const unavailable = (retryAfter: number | null = null): RefreshResult => ({ kind: 'unavailable', retryAfter });

  async function callRefresh(force: boolean): Promise<RefreshResult> {
    let response: Response;
    try {
      response = await doFetch('/api/auth/refresh', {
        method: 'POST',
        keepalive: true,
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force }),
        signal: AbortSignal.timeout(REFRESH_TIMEOUT_MS),
      });
    } catch {
      return unavailable();
    }
    if (!response.ok) {
      // Only a 401 says the sign-in is over; a 5xx, a 429 or anything else leaves it for the next try.
      if (response.status === 401) {
        token = null;
        channel?.postMessage({ type: 'signed-out' });
        return { kind: 'signedOut' };
      }
      return unavailable(parseRetryAfter(response.headers));
    }
    const body = (await response.json().catch(() => null)) as { accessToken?: string; expiresIn?: number } | null;
    if (!body?.accessToken || typeof body.expiresIn !== 'number') return unavailable();
    token = { value: body.accessToken, exp: now() + body.expiresIn * 1000 };
    channel?.postMessage({ type: 'token', token });
    return { kind: 'token', token: token.value };
  }

  /**
   * `refused` is the token Kart just rejected. A forced refresh never joins a
   * plain one already running (its flag would be lost) and never reuses the
   * refused token, not even one a broadcast put back in memory: it waits its
   * turn, uses a cached token only if it is a different one (another tab
   * already rotated), and otherwise asks the server to rotate.
   */
  const refresh = (refused?: string): Promise<RefreshResult> => {
    const force = refused !== undefined;
    if (!force && inFlight) return inFlight;
    const before = inFlight;
    const run = async (): Promise<RefreshResult> => {
      // Another tab may have refreshed while this one waited for the lock.
      if (fresh(token) && !(force && token.value === refused)) return { kind: 'token', token: token.value };
      return callRefresh(force);
    };
    const flight: Promise<RefreshResult> = (async () => {
      await before?.catch(() => {});
      return locks ? locks.request('ipac-auth-refresh', run) : run();
    })().finally(() => {
      if (inFlight === flight) inFlight = null;
    });
    inFlight = flight;
    return flight;
  };

  return {
    async accessToken() {
      if (!hasHint()) return null;
      if (fresh(token)) return token.value;
      const result = await refresh();
      if (result.kind === 'token') return result.token;
      if (result.kind === 'signedOut') return null;
      throw unavailableError(result.retryAfter);
    },
    forceRefresh(refused) {
      // The server may be holding the very token that was just refused: ask it to rotate.
      return refresh(refused);
    },
    setToken(value, expiresInSeconds) {
      token = { value, exp: now() + expiresInSeconds * 1000 };
      channel?.postMessage({ type: 'token', token });
    },
    clear() {
      token = null;
      channel?.postMessage({ type: 'signed-out' });
    },
    signedIn: hasHint,
  };
}

let shared: Session | null = null;

/** The page's one session. Created on first use so server renders never open a channel. */
export function browserSession(): Session {
  shared ??= createSession();
  return shared;
}
