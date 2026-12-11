import { intlLocale, type Locale } from '@/i18n';
import { ApiError } from '../../../domain';
import { toApiError, unavailableError, type Problem } from './errors';
import type { RefreshResult } from './session';

/**
 * The transport for Kart's store surface (`/store/v1`), following its
 * documented conventions (docs/api.md in ecommerce-api-core):
 *
 * - `X-Kart-Key: pk_…` identifies the channel; a shopper adds `Authorization: Bearer …`.
 * - `Accept-Language` picks the locale of every text field.
 * - A guest cart travels as `X-Cart-Token`; a signed-in one by Bearer alone.
 * - Errors are RFC 9457 problem+json with a stable `code` (see `errors.ts`).
 * - Writes that create something carry an `Idempotency-Key`.
 * - Lists are `{ object: "list", data, has_more, next_cursor }`; unknown fields are ignored.
 *
 * Everything it needs is injected (base URL, key, fetch, hooks), so it runs in
 * the browser, on the server and under test without touching `astro:*` or env.
 */
export interface KartList<T> {
  object: 'list';
  data: T[];
  has_more: boolean;
  next_cursor: string | null;
  total_count?: number | string;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  query?: Record<string, string | number | boolean | string[] | undefined | null>;
  body?: unknown;
  idempotencyKey?: string;
  signal?: AbortSignal;
}

export interface KartClient {
  request<T>(path: string, options?: RequestOptions): Promise<T>;
}

/**
 * The shopper's session, as the client needs it. `refresh` and `onSignedOut`
 * are for the one-shot retry after a rejected token (see `request`).
 */
export interface AuthHooks {
  accessToken(): Promise<string | null>;
  /** Renews the token after a 401: a new one, "signed out" (the only case that ends the session), or "unavailable" (try later, keep the session). */
  refresh?(refused: string): Promise<RefreshResult>;
  onSignedOut?(): void;
}

/** Only these 401s mean "the token is bad". Kart's `invalid_code` is also a 401 and must never refresh. */
const TOKEN_REASONS = new Set(['invalid_token', 'not_signed_in']);
const isTokenRejection = (error: unknown): boolean => error instanceof ApiError && error.status === 401 && TOKEN_REASONS.has(error.reason ?? '');

export interface KartClientConfig {
  baseUrl: string;
  key: string;
  locale: Locale;
  fetch?: typeof globalThis.fetch;
  timeoutMs?: number;
  auth?: AuthHooks;
  /** The guest cart's token, or null (signed in, or no cart yet). */
  cartToken?: () => string | null;
  /** Server only: passed through so a Kart log line can be tied to the storefront's. */
  requestId?: string;
  /** Server only: headers a server key adds (the declared shopper IP). Never set for a browser client. */
  extraHeaders?: Record<string, string>;
}

const DEFAULT_TIMEOUT_MS = 12_000;

function buildUrl(baseUrl: string, path: string, query: RequestOptions['query']): string {
  const url = new URL(`${baseUrl}${path}`);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === undefined || value === null || value === '') continue;
    if (Array.isArray(value)) for (const item of value) url.searchParams.append(`${key}[]`, item);
    else url.searchParams.set(key, String(value));
  }
  return url.toString();
}

/** Text first, then JSON only when the server says so: an HTML error page must never become a SyntaxError. */
function parseJson(text: string, response: Response): unknown {
  if (!text || !/json/i.test(response.headers.get('content-type') ?? '')) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

export function createKartClient(config: KartClientConfig): KartClient {
  const doFetch = config.fetch ?? ((input, init) => globalThis.fetch(input, init));
  const timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  async function send<T>(path: string, options: RequestOptions, access: string | null): Promise<T> {
    if (!config.baseUrl) throw new ApiError({ code: 'unavailable', status: 503, message: 'PUBLIC_API_URL is not set.' });
    const headers: Record<string, string> = { Accept: 'application/json', 'Accept-Language': intlLocale[config.locale] };
    if (config.key) headers['X-Kart-Key'] = config.key;
    if (access) headers.Authorization = `Bearer ${access}`;
    const cartToken = config.cartToken?.();
    if (cartToken) headers['X-Cart-Token'] = cartToken;
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    if (options.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey;
    if (config.requestId) headers['X-Request-Id'] = config.requestId;
    Object.assign(headers, config.extraHeaders);

    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
    let response: Response;
    try {
      response = await doFetch(buildUrl(config.baseUrl, path, options.query), {
        method: options.method ?? 'GET',
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal,
        // Kart never redirects an API call; following one could carry the Bearer to another origin.
        redirect: 'error',
      });
    } catch (cause) {
      throw new ApiError({
        code: 'network_error',
        status: 0,
        message: cause instanceof Error ? cause.message : 'The request did not reach the API.',
        reason: timeout.aborted ? 'timeout' : null,
      });
    }

    if (response.status === 204) return undefined as T;
    let text: string;
    try {
      text = await response.text();
    } catch (cause) {
      // The body can stall or break after the headers came: the same two outcomes as the fetch above, never a raw DOMException.
      throw new ApiError({
        code: 'network_error',
        status: 0,
        message: cause instanceof Error ? cause.message : 'The response body could not be read.',
        reason: timeout.aborted ? 'timeout' : null,
      });
    }
    const data = parseJson(text, response);
    if (response.ok) {
      if (text && data === null) throw toApiError(502, null, response.headers);
      return (data ?? undefined) as T;
    }
    throw toApiError(response.status, data as Problem | null, response.headers);
  }

  return {
    /**
     * A request that carried a Bearer and was refused for a token reason gets
     * one refresh and one retry. A second refusal ends the session; nothing
     * ever refreshes twice for one call, and never on status alone.
     */
    async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
      const access = (await config.auth?.accessToken()) ?? null;
      try {
        return await send<T>(path, options, access);
      } catch (error) {
        if (!access || !config.auth?.refresh || !isTokenRejection(error)) throw error;
        const renewed = await config.auth.refresh(access);
        if (renewed.kind === 'signedOut') {
          config.auth.onSignedOut?.();
          throw error;
        }
        // An outage while renewing says nothing about the sign-in: keep it and report the outage.
        if (renewed.kind === 'unavailable') throw unavailableError(renewed.retryAfter);
        try {
          return await send<T>(path, options, renewed.token);
        } catch (second) {
          if (isTokenRejection(second)) config.auth.onSignedOut?.();
          throw second;
        }
      }
    },
  };
}
