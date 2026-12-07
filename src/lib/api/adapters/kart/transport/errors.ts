/**
 * Turns a failed Kart answer into an `ApiError`. Kart's codes are many and
 * its status codes are not always what a UI wants to branch on, so the UI
 * keeps a small vocabulary (`code`) and the raw Kart code rides along as
 * `reason`. The table was checked against Kart's `app/core/errors.py` and the
 * codes its modules raise.
 */
import { ApiError, type FieldError } from '../../../domain';

export interface Problem {
  title?: string;
  status?: number;
  code?: string;
  detail?: string;
  errors?: (Omit<FieldError, 'message'> & { message?: string })[];
  request_id?: string;
}

const UNAUTHENTICATED = new Set(['invalid_token', 'not_signed_in', 'unauthenticated']);
const INVALID = new Set(['invalid', 'missing', 'unsupported_locale', 'invalid_custom_field', 'unknown_country', 'confirm_email_mismatch']);
const RATE_LIMITED = new Set(['rate_limited', 'too_many_attempts', 'sign_in_locked']);
const CONFLICT = new Set(['conflict', 'version_conflict', 'idempotency_in_progress', 'cart_checking_out', 'both_signed_in']);
const UNAVAILABLE = new Set(['unavailable', 'auth_unavailable', 'storage_unavailable', 'store_suspended', 'unsubscribe_unavailable']);
/** A client bug (a missing or malformed key), not something a shopper can fix. */
const CLIENT_BUG = new Set(['idempotency_key_required', 'idempotency_key_invalid']);

/** What the status says when the body does not (or is not JSON). */
function codeFromStatus(status: number): string {
  if (status === 400) return 'bad_request';
  if (status === 401) return 'unauthenticated';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'not_found';
  if (status === 409) return 'conflict';
  if (status === 422) return 'invalid';
  if (status === 429) return 'rate_limited';
  if (status === 502 || status === 503 || status === 504) return 'unavailable';
  return 'internal_error';
}

function codeFromReason(reason: string, status: number): string {
  if (UNAUTHENTICATED.has(reason)) return 'unauthenticated';
  if (INVALID.has(reason) || reason === 'invalid_code') return 'invalid';
  if (RATE_LIMITED.has(reason)) return 'rate_limited';
  if (CONFLICT.has(reason)) return 'conflict';
  if (UNAVAILABLE.has(reason)) return 'unavailable';
  if (CLIENT_BUG.has(reason)) return 'internal_error';
  // Anything else Kart names on purpose (not_found, insufficient_stock, cursor_mismatch…) passes
  // through; only an unknown server failure is hidden behind the generic code.
  return status >= 500 ? 'internal_error' : reason;
}

export function parseRetryAfter(headers: Headers): number | null {
  const raw = headers.get('Retry-After');
  if (!raw) return null;
  const seconds = Number(raw);
  return Number.isFinite(seconds) && seconds >= 0 ? Math.ceil(seconds) : null;
}

export function toApiError(status: number, problem: Problem | null, headers: Headers): ApiError {
  const reason = problem?.code ?? null;
  const code = reason ? codeFromReason(reason, status) : codeFromStatus(status);
  // The storefront's own routes send field errors as `field` + `code` only; the UI words them from the code.
  let errors = problem?.errors?.map((item) => ({ ...item, message: item.message ?? '' }));
  if (reason === 'invalid_code' && !errors?.some((item) => item.field === 'code')) {
    errors = [...(errors ?? []), { field: 'code', code: 'invalid_code', message: problem?.detail ?? 'That code is not right.' }];
  }
  return new ApiError({
    code,
    status: problem?.status ?? status,
    message: problem?.detail ?? problem?.title ?? `The request failed (${status}).`,
    errors,
    requestId: problem?.request_id ?? headers.get('X-Request-Id'),
    reason,
    retryAfter: parseRetryAfter(headers),
  });
}

/** The session could not be renewed because of an outage, not because the sign-in ended. */
export const unavailableError = (retryAfter: number | null): ApiError =>
  new ApiError({ code: 'unavailable', status: 503, message: 'The session could not be renewed right now.', reason: 'refresh_unavailable', retryAfter });
