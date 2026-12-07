import { atom } from 'nanostores';
import type { Locale } from '@/i18n';
import { getApi, isApiError, type Session } from '@/lib/api';

/**
 * Kart could not be reached to restore the session. It is a store state, not a
 * domain one: it says nothing about whether the shopper is signed in, so it
 * must never redirect or sign out. `customer?: never` keeps `session?.customer`
 * compiling (and `undefined`) in every consumer.
 */
export interface SessionUnavailable {
  unavailable: true;
  retryAfter: number | null;
  customer?: never;
}

/** `undefined` until the first answer: UI that depends on being signed in waits instead of flashing the guest state. `null` is signed out. */
export type SessionState = Session | null | undefined | SessionUnavailable;

export const $session = atom<SessionState>(undefined);

export const isUnavailable = (state: SessionState): state is SessionUnavailable => state !== null && state !== undefined && 'unavailable' in state;

/** An outage becomes the state; any other failure is a bug or a real answer and is not hidden. */
export function unavailableFrom(cause: unknown): SessionUnavailable | null {
  return isApiError(cause) && (cause.code === 'unavailable' || cause.code === 'network_error') ? { unavailable: true, retryAfter: cause.retryAfter } : null;
}

export async function loadSession(locale: Locale): Promise<Session | null> {
  try {
    const session = await getApi(locale).auth.getSession();
    $session.set(session);
    return session;
  } catch (cause) {
    const state = unavailableFrom(cause);
    if (!state) throw cause;
    $session.set(state);
    return null;
  }
}

export async function signOut(locale: Locale): Promise<void> {
  await getApi(locale).auth.signOut();
  $session.set(null);
}
