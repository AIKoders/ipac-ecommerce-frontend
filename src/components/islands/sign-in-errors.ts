/**
 * What the sign-in card says when Kart (or the BFF in front of it) refuses a
 * step, and how long "send a new code" stays locked. Pure on purpose: the card
 * only renders what this decides, so every KART-84 row is testable without a
 * browser. It branches on `ApiError.code` and `reason`, never on message text.
 */
import { isApiError } from '@/lib/api';

export type SignInStep = 'request' | 'verify';

export interface SignInError {
  /** The dictionary that holds `key`. */
  ns: 'auth' | 'common';
  key: string;
  /** Seconds from `Retry-After` when Kart sent one on a 429. */
  retryAfter: number | null;
}

/** How long a new code is held back after a successful request. */
export const RESEND_SECONDS = 60;

/** After a 429 Kart's own wait wins when it is longer than the usual one. */
export const resendDelay = (retryAfter: number | null): number => Math.max(RESEND_SECONDS, retryAfter ?? 0);

const generic: SignInError = { ns: 'common', key: 'genericError', retryAfter: null };

export function signInError(cause: unknown, step: SignInStep): SignInError {
  if (!isApiError(cause)) return generic;
  switch (cause.code) {
    case 'invalid':
      // Kart refuses a locale only if the page sent one it does not serve: not something the shopper can fix.
      if (cause.reason === 'unsupported_locale') return generic;
      return step === 'request' ? { ns: 'common', key: 'invalidEmail', retryAfter: null } : { ns: 'auth', key: 'invalidCode', retryAfter: null };
    case 'rate_limited':
      return { ns: 'auth', key: cause.reason === 'sign_in_locked' ? 'codeLocked' : 'tooManyAttempts', retryAfter: cause.retryAfter };
    case 'account_disabled':
      return { ns: 'auth', key: 'accountDisabled', retryAfter: null };
    case 'feature_disabled':
      return { ns: 'auth', key: 'signInDisabled', retryAfter: null };
    case 'unavailable':
    case 'network_error':
      return { ns: 'auth', key: 'signInUnavailable', retryAfter: null };
    default:
      return generic;
  }
}
