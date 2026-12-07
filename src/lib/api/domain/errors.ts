/**
 * The one error type the API layer throws, shaped after Kart's RFC 9457
 * problem+json (`code`, `status`, `detail`, per-field `errors`). UI code
 * branches on `code`, never on message text. `code` is the UI's vocabulary;
 * the backend's own code, when there is one, is kept in `reason` for logs and
 * for the few transport decisions that need it (the 401 refresh retry).
 */
export interface FieldError {
  field: string;
  code: string;
  message: string;
}

export type ApiErrorCode =
  | 'bad_request'
  | 'unauthenticated'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'invalid'
  | 'rate_limited'
  | 'internal_error'
  | 'unavailable'
  | 'network_error'
  | (string & {});

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;
  readonly errors: FieldError[];
  readonly requestId: string | null;
  /** The backend's own code (`invalid_token`, `sign_in_locked`…), or null when none was sent. */
  readonly reason: string | null;
  /** Seconds to wait before retrying, from `Retry-After`. */
  readonly retryAfter: number | null;

  constructor(init: {
    code: ApiErrorCode;
    status: number;
    message: string;
    errors?: FieldError[];
    requestId?: string | null;
    reason?: string | null;
    retryAfter?: number | null;
  }) {
    super(init.message);
    this.name = 'ApiError';
    this.code = init.code;
    this.status = init.status;
    this.errors = init.errors ?? [];
    this.requestId = init.requestId ?? null;
    this.reason = init.reason ?? null;
    this.retryAfter = init.retryAfter ?? null;
  }

  static notFound(what: string): ApiError {
    return new ApiError({ code: 'not_found', status: 404, message: `${what} was not found.` });
  }

  static unauthenticated(): ApiError {
    return new ApiError({ code: 'unauthenticated', status: 401, message: 'Sign in to continue.' });
  }

  static invalid(errors: FieldError[]): ApiError {
    return new ApiError({ code: 'invalid', status: 422, message: 'Some fields are not valid.', errors });
  }
}

export const isApiError = (error: unknown): error is ApiError => error instanceof ApiError;
