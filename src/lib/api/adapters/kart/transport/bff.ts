/**
 * Calls to the storefront's own `/api/auth/*` routes (the BFF that holds the
 * refresh cookie). They answer with Kart's problem+json when something fails,
 * so the same error mapping applies as for a direct Kart call.
 */
import { ApiError } from '../../../domain';
import { toApiError, type Problem } from './errors';

/** Above the route's own 20 s wait for Kart (and its 25 s maxDuration), so the server answers first. */
export const BFF_TIMEOUT_MS = 30_000;

export async function postBff<T>(path: string, body: unknown, fetchImpl?: typeof globalThis.fetch): Promise<T> {
  const doFetch = fetchImpl ?? ((input: RequestInfo | URL, init?: RequestInit) => globalThis.fetch(input, init));
  let response: Response;
  try {
    response = await doFetch(path, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(BFF_TIMEOUT_MS),
    });
  } catch (cause) {
    throw new ApiError({ code: 'network_error', status: 0, message: cause instanceof Error ? cause.message : 'The request did not reach the server.' });
  }
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  let data: unknown = null;
  if (text && /json/i.test(response.headers.get('content-type') ?? '')) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (response.ok) {
    if (text && data === null) throw toApiError(502, null, response.headers);
    return data as T;
  }
  throw toApiError(response.status, data as Problem | null, response.headers);
}
