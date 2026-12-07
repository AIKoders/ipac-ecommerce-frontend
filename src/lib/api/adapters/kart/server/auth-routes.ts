/**
 * The three session routes behind `/api/auth/*`, as plain handlers. They are
 * the storefront's backend-for-frontend for sign-in: Kart's refresh token is
 * single use and must never reach page JavaScript, so it lives in an httpOnly
 * cookie and only these handlers read it.
 *
 * - verify: trades the emailed code for tokens server-side (forwarding the
 *   guest cart token so Kart merges that cart), sets the cookies, answers with
 *   the access token and the customer;
 * - refresh: hands back the access token cached in its own cookie while that
 *   is still live (no call to Kart, so no rotation: two quick navigations or
 *   tabs would otherwise burn the single-use refresh token); otherwise swaps
 *   the cookie's refresh token for the next pair. `{ force: true }` skips the
 *   cache, for a client whose token Kart just refused;
 * - sign-out: best effort at Kart, always clears the cookies.
 *
 * A failure from Kart is passed on as its own problem+json (status, code,
 * errors, request id, Retry-After) so the browser maps it with the same error
 * table as a direct call. Every answer is `private, no-store`. Handlers never
 * put a token into an error message or a log.
 */
import { defaultLocale, isLocale, type Locale } from '@/i18n';
import { ApiError } from '../../../domain';
import { toSignedIn, toTokenPair } from '../mappers/auth';
import { ROUTES } from '../routes';
import { createKartClient } from '../transport/client';
import type { KartSignedIn, KartTokenPair, KartVerifyBody, KartRefreshBody } from '../types/auth';
import { clearAccessToken, clearAuthCookies, clearGuestCart, readAccessToken, readGuestCart, readRefreshToken, setAccessToken, setSession, type CookieEnv, type CookieJar } from './cookies';

export interface AuthRoutesDeps {
  baseUrl: string;
  key: string;
  fetch?: typeof globalThis.fetch;
  dev?: boolean;
  now?: () => number;
}

export interface RouteContext {
  request: Request;
  cookies: CookieJar;
}

const NO_STORE = { 'Cache-Control': 'private, no-store' };

const jsonResponse = (body: unknown): Response => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json', ...NO_STORE } });

function problemResponse(status: number, body: Record<string, unknown>, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify({ status, ...body }), { status, headers: { 'Content-Type': 'application/problem+json', ...NO_STORE, ...headers } });
}

/** Kart's own answer, as it came, so the browser can map it like a direct call. */
function passThrough(error: ApiError): Response {
  // A call that never got an answer (network, timeout) is an outage from the browser's side.
  if (error.status === 0) return problemResponse(503, { code: 'unavailable', detail: 'The sign-in service is not reachable right now.' });
  return problemResponse(
    error.status,
    { code: error.reason ?? error.code, detail: error.message, ...(error.errors.length ? { errors: error.errors } : {}), ...(error.requestId ? { request_id: error.requestId } : {}) },
    error.retryAfter === null ? {} : { 'Retry-After': String(error.retryAfter) },
  );
}

async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json();
    return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const invalid = (errors: { field: string; code: string; message: string }[]): Response => problemResponse(422, { code: 'invalid', detail: 'Some fields are not valid.', errors });

export function createAuthRoutes(deps: AuthRoutesDeps) {
  const cookieEnv: CookieEnv = { dev: deps.dev, now: deps.now };

  const kartFor = (request: Request, locale: Locale, cartToken: string | null) =>
    createKartClient({
      baseUrl: deps.baseUrl,
      key: deps.key,
      locale,
      fetch: deps.fetch,
      cartToken: () => cartToken,
      requestId: request.headers.get('X-Request-Id') ?? undefined,
    });

  return {
    async verify({ request, cookies }: RouteContext): Promise<Response> {
      const body = await readBody(request);
      const email = typeof body?.email === 'string' ? body.email.trim() : '';
      const code = typeof body?.code === 'string' ? body.code.trim() : '';
      const errors = [
        ...(email ? [] : [{ field: 'email', code: 'missing', message: 'Enter your email.' }]),
        ...(code ? [] : [{ field: 'code', code: 'missing', message: 'Enter the code.' }]),
      ];
      if (errors.length) return invalid(errors);

      const locale = isLocale(body?.locale) ? body.locale : defaultLocale;
      try {
        const wire = await kartFor(request, locale, readGuestCart(cookies, cookieEnv)).request<KartSignedIn>(ROUTES.authVerifyCode, {
          method: 'POST',
          body: { email, code } satisfies KartVerifyBody,
        });
        const signedIn = toSignedIn(wire);
        setSession(cookies, signedIn, cookieEnv);
        setAccessToken(cookies, signedIn.accessToken, signedIn.expiresIn, cookieEnv);
        // Kart merged or adopted the guest cart on sign-in; its token is spent.
        clearGuestCart(cookies, cookieEnv);
        return jsonResponse({ accessToken: signedIn.accessToken, expiresIn: signedIn.expiresIn, customer: signedIn.customer });
      } catch (error) {
        if (error instanceof ApiError) return passThrough(error);
        throw error;
      }
    },

    async refresh({ request, cookies }: RouteContext): Promise<Response> {
      const force = (await readBody(request))?.force === true;
      if (force) {
        clearAccessToken(cookies, cookieEnv);
      } else {
        const cached = readAccessToken(cookies, cookieEnv);
        if (cached) return jsonResponse({ accessToken: cached.token, expiresIn: cached.expiresIn });
      }
      const refreshToken = readRefreshToken(cookies, cookieEnv);
      if (!refreshToken) {
        // Nothing to refresh: say so without bothering Kart, and drop a stale hint.
        clearAuthCookies(cookies, cookieEnv);
        return problemResponse(401, { code: 'not_signed_in', detail: 'Sign in to continue.' });
      }
      try {
        const wire = await kartFor(request, defaultLocale, null).request<KartTokenPair>(ROUTES.authRefresh, {
          method: 'POST',
          body: { refresh_token: refreshToken } satisfies KartRefreshBody,
        });
        const pair = toTokenPair(wire);
        setSession(cookies, pair, cookieEnv);
        setAccessToken(cookies, pair.accessToken, pair.expiresIn, cookieEnv);
        return jsonResponse({ accessToken: pair.accessToken, expiresIn: pair.expiresIn });
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
        // Only a refused token ends the session; an outage leaves the cookies for the next try.
        if (error.status === 401 && error.reason === 'invalid_token') clearAuthCookies(cookies, cookieEnv);
        return passThrough(error);
      }
    },

    async signOut({ request, cookies }: RouteContext): Promise<Response> {
      const refreshToken = readRefreshToken(cookies, cookieEnv);
      if (refreshToken) {
        try {
          await kartFor(request, defaultLocale, null).request<void>(ROUTES.authSignOut, { method: 'POST', body: { refresh_token: refreshToken } satisfies KartRefreshBody });
        } catch (error) {
          // Best effort: the shopper is signed out here whatever Kart says.
          if (!(error instanceof ApiError)) throw error;
        }
      }
      clearAuthCookies(cookies, cookieEnv);
      clearGuestCart(cookies, cookieEnv);
      return new Response(null, { status: 204, headers: NO_STORE });
    },
  };
}
