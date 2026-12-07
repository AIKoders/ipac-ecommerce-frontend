/**
 * The browser side of the shopper's session: the access token lives here, in
 * memory only, and is renewed through `/api/auth/refresh` (the refresh token
 * is an httpOnly cookie this code never sees).
 *
 * Kart refresh tokens are single use. Kart forgives one replay of a rotated
 * token for 60 s (KART-340 G2), which only covers one lost answer or a second
 * tab; two refreshes in flight beyond that still revoke the whole sign-in.
 * Hence:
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
 * gets an `unavailable` ApiError to retry later. The one exception is the
 * route's timeout 503 (`Retry-After`): the outcome is unknown, so the same
 * flight retries once after that wait, and only while Kart's 60 s replay window
 * is surely open (`RETRY_BUDGET_MS`). Past it nothing retries on its own and
 * the state stays `unavailable`: recovery is only guaranteed inside the window.
 *
 * The customer travels with the token: the refresh route answers both (KART-340
 * and the customer cookie, D4), so building the session never needs `GET /me`.
 * A refresh answer without the customer is `unavailable`, never a half session.
 *
 * Tabs tell each other about new tokens and sign-outs on a BroadcastChannel;
 * `subscribe` is how the stores hear about it (`boot.ts`).
 */

import type { Customer } from '../../../domain';
import { parseRetryAfter, unavailableError } from './errors';

export type RefreshResult = { kind: 'token'; token: string } | { kind: 'signedOut' } | { kind: 'unavailable'; retryAfter: number | null };

/** A token is renewed this long before it expires, so a request never leaves with one about to die. */
const SKEW_MS = 30_000;
/**
 * A stalled refresh is an outage, not a reason to hold every request forever.
 * Above the route's own 20 s wait for Kart, so the server's answer arrives before the browser gives up (D5).
 */
export const REFRESH_TIMEOUT_MS = 30_000;
/**
 * The automatic retry of a timed-out refresh must start well inside Kart's 60 s replay window, counted from the start of the request
 * that timed out. 45 s leaves a margin for clock and network slack; past it a replay could revoke the family, so we do not try.
 */
export const RETRY_BUDGET_MS = 45_000;
const HINT = /(?:^|;\s*)ipac_signed_in=1(?:;|$)/;

interface Token {
  value: string;
  exp: number;
  customer: Customer;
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
  /** Tests only; the wait before the automatic retry. */
  sleep?: (ms: number) => Promise<void>;
}

export interface Session {
  /** The live access token, refreshing when needed; null when signed out. Throws an `unavailable` ApiError when the refresh could not be done. */
  accessToken(): Promise<string | null>;
  /** Gets a token other than `refused`, the one a 401 just rejected, rotating on the server if need be. */
  forceRefresh(refused: string): Promise<RefreshResult>;
  /** The customer that came with the live token; null when signed out or nothing was loaded yet. */
  customer(): Customer | null;
  /** Stores a token the server just issued (sign-in), with its customer. */
  setToken(value: string, expiresInSeconds: number, customer: Customer): void;
  /** Hears sign-ins, changed customers and sign-outs, here and in other tabs: the customer, or null when signed out. Returns the unsubscribe. */
  subscribe(listener: (customer: Customer | null) => void): () => void;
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

const isCustomer = (value: unknown): value is Customer =>
  typeof value === 'object' && value !== null && typeof (value as Customer).id === 'string' && typeof (value as Customer).email === 'string' && typeof (value as Customer).firstName === 'string' && ((value as Customer).company === null || typeof (value as Customer).company === 'string');

const isToken = (value: unknown): value is Token =>
  typeof value === 'object' && value !== null && typeof (value as Token).value === 'string' && typeof (value as Token).exp === 'number' && isCustomer((value as Token).customer);

export function createSession(deps: SessionDeps = {}): Session {
  const doFetch = deps.fetch ?? ((input, init) => globalThis.fetch(input, init));
  const now = deps.now ?? Date.now;
  const hasHint = deps.hasHint ?? defaultHasHint;
  const locks = deps.locks === undefined ? defaultLocks() : deps.locks;
  const channel = deps.channel === undefined ? defaultChannel() : deps.channel;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  let token: Token | null = null;
  let inFlight: Promise<RefreshResult> | null = null;

  const fresh = (candidate: Token | null): candidate is Token => candidate !== null && candidate.exp - SKEW_MS > now();

  const listeners = new Set<(customer: Customer | null) => void>();
  const notify = (customer: Customer | null): void => {
    for (const listener of listeners) {
      // One broken listener must not keep the others from hearing a sign-out.
      try {
        listener(customer);
      } catch {
        /* ignored */
      }
    }
  };

  channel?.addEventListener('message', (event) => {
    const message = event.data as { type?: string; token?: unknown } | null;
    if (message?.type === 'token' && isToken(message.token)) {
      const previous = token?.customer;
      // A tab whose own token was not fresh may be showing the unavailable state: the broadcast has to heal it, whoever the customer is.
      const wasFresh = fresh(token);
      token = message.token;
      // Same comparison as a local refresh: a rotation in another tab is not news for a tab that already had a live token for this customer.
      if (!wasFresh || !previous || JSON.stringify(previous) !== JSON.stringify(token.customer)) notify(token.customer);
    }
    if (message?.type === 'signed-out') {
      token = null;
      notify(null);
    }
  });

  const unavailable = (retryAfter: number | null = null): RefreshResult => ({ kind: 'unavailable', retryAfter });

  async function callRefresh(force: boolean, retried = false): Promise<RefreshResult> {
    const startedAt = now();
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
        notify(null);
        return { kind: 'signedOut' };
      }
      const retryAfter = parseRetryAfter(response.headers);
      // Retry on any 503 that carries Retry-After: that covers both the route's own timeout answer and Kart's own 503. It is safe because
      // a 5xx means Kart did not rotate the token, so replaying the same one is valid. It happens at most once, in this same flight (so
      // single-flight and the lock still hold), and only if the retry would still start inside the budget.
      if (!retried && response.status === 503 && retryAfter !== null && now() - startedAt + retryAfter * 1000 < RETRY_BUDGET_MS) {
        await sleep(retryAfter * 1000);
        return callRefresh(force, true);
      }
      return unavailable(retryAfter);
    }
    const body = (await response.json().catch(() => null)) as { accessToken?: string; expiresIn?: number; customer?: unknown } | null;
    if (!body?.accessToken || typeof body.expiresIn !== 'number' || !isCustomer(body.customer)) return unavailable();
    const previous = token?.customer;
    token = { value: body.accessToken, exp: now() + body.expiresIn * 1000, customer: body.customer };
    channel?.postMessage({ type: 'token', token });
    // A rotation every few minutes is not news; a new or changed customer is.
    if (!previous || JSON.stringify(previous) !== JSON.stringify(token.customer)) notify(token.customer);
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
    customer: () => token?.customer ?? null,
    setToken(value, expiresInSeconds, customer) {
      token = { value, exp: now() + expiresInSeconds * 1000, customer };
      channel?.postMessage({ type: 'token', token });
      notify(customer);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    clear() {
      token = null;
      channel?.postMessage({ type: 'signed-out' });
      notify(null);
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
