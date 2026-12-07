import { intlLocale, type Locale } from '@/i18n';
import { ApiError } from '../../../domain';
import { toApiError, type Problem } from './errors';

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

/** The shopper's access token, supplied by the browser session. */
export interface AuthHooks {
  accessToken(): Promise<string | null>;
}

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

  return {
    async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
      if (!config.baseUrl) throw new ApiError({ code: 'unavailable', status: 503, message: 'PUBLIC_API_URL is not set.' });
      const headers: Record<string, string> = { Accept: 'application/json', 'Accept-Language': intlLocale[config.locale] };
      if (config.key) headers['X-Kart-Key'] = config.key;
      const access = await config.auth?.accessToken();
      if (access) headers.Authorization = `Bearer ${access}`;
      const cartToken = config.cartToken?.();
      if (cartToken) headers['X-Cart-Token'] = cartToken;
      if (options.body !== undefined) headers['Content-Type'] = 'application/json';
      if (options.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey;
      if (config.requestId) headers['X-Request-Id'] = config.requestId;

      const timeout = AbortSignal.timeout(timeoutMs);
      const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
      let response: Response;
      try {
        response = await doFetch(buildUrl(config.baseUrl, path, options.query), {
          method: options.method ?? 'GET',
          headers,
          body: options.body === undefined ? undefined : JSON.stringify(options.body),
          signal,
          redirect: 'follow',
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
      const text = await response.text();
      const data = parseJson(text, response);
      if (response.ok) {
        if (text && data === null) throw toApiError(502, null, response.headers);
        return (data ?? undefined) as T;
      }
      throw toApiError(response.status, data as Problem | null, response.headers);
    },
  };
}
