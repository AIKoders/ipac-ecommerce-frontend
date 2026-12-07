/**
 * The three session routes behind `/api/auth/*`, as plain handlers. They are
 * the storefront's backend-for-frontend for sign-in: Kart's refresh token is
 * single use and must never reach page JavaScript, so it lives in an httpOnly
 * cookie and only these handlers read it.
 *
 * - verify: trades the emailed code for tokens server-side (forwarding the
 *   guest cart token so Kart merges that cart), sets the cookies (refresh,
 *   access, customer), answers with the access token and the customer;
 * - refresh: hands back the access token and customer cached in their own
 *   cookies while those are live (no call to Kart, so no rotation: two quick
 *   navigations or tabs would otherwise burn the single-use refresh token);
 *   otherwise swaps the cookie's refresh token for the next pair, which comes
 *   with the customer (KART-340). The answer always carries the customer, so
 *   the browser never needs `GET /me`. `{ force: true }` skips the cache, for
 *   a client whose token Kart just refused;
 * - sign-out: best effort at Kart, always clears the cookies.
 *
 * A failure from Kart is passed on as problem+json carrying only stable
 * identifiers (status, code, per-field `field` + `code`, request id,
 * Retry-After), so the browser maps it with the same error table as a direct
 * call and the UI picks its own translated copy from the code. No route sends
 * human text. Every answer is `private, no-store`, as Kart's are to a server
 * key. These routes are the only callers that send the store server key
 * (`sk_…`, KART-340 G1) plus the shopper's IP; the browser keeps the pk_. Handlers never
 * put a token into an error message or a log.
 */
import { defaultLocale, isLocale, type Locale } from '@/i18n';
import { ApiError } from '../../../domain';
import { toSignedIn } from '../mappers/auth';
import { ROUTES } from '../routes';
import { createKartClient, type RequestOptions } from '../transport/client';
import type { KartSignedIn, KartVerifyBody, KartRefreshBody } from '../types/auth';
import { shopperIp } from './shopper-ip';
import { clearAccessToken, clearAuthCookies, clearGuestCart, readAccessToken, readCustomer, readGuestCart, readRefreshToken, setAccessToken, setCustomer, setSession, type CookieEnv, type CookieJar } from './cookies';

/**
 * How long a route waits for Kart. Kept under the function's `maxDuration`
 * (25 s, astro.config.ts) so Vercel never kills a route that could still
 * answer a clean 503, and under the browser's 30 s wait for the route.
 */
export const KART_TIMEOUT_MS = 20_000;

/** What the refresh timeout 503 tells the browser to wait before its one automatic retry (session.ts, transport/). */
export const REFRESH_RETRY_AFTER_S = 2;

export interface AuthRoutesDeps {
  baseUrl: string;
  /** The publishable key: what the routes send when there is no server key (dev and staging). */
  key: string;
  /** The store server key (`sk_…`, KART-340 G1). Server only; when present it replaces `key` on every call. */
  serverKey?: string;
  /** Production deploys must run with the server key: without it the routes refuse instead of sending the publishable one. */
  production?: boolean;
  fetch?: typeof globalThis.fetch;
  dev?: boolean;
  now?: () => number;
  /** Tests only; defaults to `KART_TIMEOUT_MS`. */
  timeoutMs?: number;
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
  if (error.status === 0) return problemResponse(503, { code: 'unavailable' });
  return problemResponse(
    error.status,
    { code: error.reason ?? error.code, ...(error.errors.length ? { errors: error.errors.map(({ field, code }) => ({ field, code })) } : {}), ...(error.requestId ? { request_id: error.requestId } : {}) },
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

const invalid = (errors: { field: string; code: string }[]): Response => problemResponse(422, { code: 'invalid', errors });

export function createAuthRoutes(deps: AuthRoutesDeps) {
  const cookieEnv: CookieEnv = { dev: deps.dev, now: deps.now };

  // The id is minted here, never taken from the incoming request: a caller must not choose what lands in Kart's logs.
  const kartFor = (locale: Locale, cartToken: string | null, request: Request, ip: string | null) =>
    createKartClient({
      baseUrl: deps.baseUrl,
      key: deps.serverKey || deps.key,
      extraHeaders: ip ? { 'X-Kart-Shopper-Ip': ip } : undefined,
      locale,
      fetch: deps.fetch,
      timeoutMs: deps.timeoutMs ?? KART_TIMEOUT_MS,
      cartToken: () => cartToken,
      requestId: crypto.randomUUID(),
    });

  /**
   * One call to Kart. The shopper IP is only declared when it is one public address (shopper-ip.ts mirrors Kart's rule), and if Kart
   * still answers 400 `invalid_shopper_ip` the same call is made ONCE more without the header (Kart then uses the connection address).
   * That is safe for refresh: Kart checks the header in the API-key dependency (app/core/api_key_auth.py:759, raising at :666-674),
   * before any route handler runs, so a 400 means nothing was rotated.
   */
  async function callKart<T>(locale: Locale, cartToken: string | null, request: Request, path: string, options: RequestOptions): Promise<T> {
    const ip = deps.serverKey ? shopperIp(request.headers) : null;
    try {
      return await kartFor(locale, cartToken, request, ip).request<T>(path, options);
    } catch (error) {
      if (ip && error instanceof ApiError && error.status === 400 && error.reason === 'invalid_shopper_ip') return kartFor(locale, cartToken, request, null).request<T>(path, options);
      throw error;
    }
  }

  // Belt for the build gate (validatePlan): a production deploy that slipped through without the server key must not sign shoppers in with the publishable one.
  const missingServerKey = (): Response | null => (deps.production && !deps.serverKey ? problemResponse(503, { code: 'unavailable' }) : null);

  /** The three cookies of a sign-in or a rotation, written together so they share one life. */
  function storeSession(cookies: CookieJar, signedIn: ReturnType<typeof toSignedIn>): void {
    setSession(cookies, signedIn, cookieEnv);
    setAccessToken(cookies, signedIn.accessToken, signedIn.expiresIn, cookieEnv);
    setCustomer(cookies, signedIn.customer, signedIn.expiresIn, cookieEnv);
  }

  return {
    async verify({ request, cookies }: RouteContext): Promise<Response> {
      const refused = missingServerKey();
      if (refused) return refused;
      const body = await readBody(request);
      const email = typeof body?.email === 'string' ? body.email.trim() : '';
      const code = typeof body?.code === 'string' ? body.code.trim() : '';
      const errors = [
        ...(email ? [] : [{ field: 'email', code: 'missing' }]),
        ...(code ? [] : [{ field: 'code', code: 'missing' }]),
      ];
      if (errors.length) return invalid(errors);

      const locale = isLocale(body?.locale) ? body.locale : defaultLocale;
      try {
        const wire = await callKart<KartSignedIn>(locale, readGuestCart(cookies, cookieEnv), request, ROUTES.authVerifyCode, {
          method: 'POST',
          body: { email, code } satisfies KartVerifyBody,
        });
        const signedIn = toSignedIn(wire);
        storeSession(cookies, signedIn);
        // Kart merged or adopted the guest cart on sign-in; its token is spent.
        clearGuestCart(cookies, cookieEnv);
        return jsonResponse({ accessToken: signedIn.accessToken, expiresIn: signedIn.expiresIn, customer: signedIn.customer });
      } catch (error) {
        if (error instanceof ApiError) return passThrough(error);
        throw error;
      }
    },

    async refresh({ request, cookies }: RouteContext): Promise<Response> {
      const refused = missingServerKey();
      if (refused) return refused;
      const force = (await readBody(request))?.force === true;
      if (force) {
        clearAccessToken(cookies, cookieEnv);
      } else {
        // The token is only as good as the customer that goes with it: one without the other is a miss.
        const cached = readAccessToken(cookies, cookieEnv);
        const cachedCustomer = readCustomer(cookies, cookieEnv);
        if (cached && cachedCustomer) return jsonResponse({ accessToken: cached.token, expiresIn: cached.expiresIn, customer: cachedCustomer });
      }
      const refreshToken = readRefreshToken(cookies, cookieEnv);
      if (!refreshToken) {
        // Nothing to refresh: say so without bothering Kart, and drop a stale hint.
        clearAuthCookies(cookies, cookieEnv);
        return problemResponse(401, { code: 'not_signed_in' });
      }
      try {
        const wire = await callKart<KartSignedIn>(defaultLocale, null, request, ROUTES.authRefresh, {
          method: 'POST',
          body: { refresh_token: refreshToken } satisfies KartRefreshBody,
        });
        // A rotation without the customer (a Kart without KART-340 PR1) already spent the old refresh token: keep the new one so the
        // sign-in survives, but cache no access token or customer (the pair is only ever read together) and report the bad answer.
        if (!wire?.customer) {
          if (wire?.refresh_token && wire.refresh_expires_at) setSession(cookies, { refreshToken: wire.refresh_token, refreshExpiresAt: wire.refresh_expires_at }, cookieEnv);
          throw new ApiError({ code: 'unavailable', status: 502, message: 'Kart answered the refresh without the customer.', reason: 'bad_gateway' });
        }
        const signedIn = toSignedIn(wire);
        storeSession(cookies, signedIn);
        return jsonResponse({ accessToken: signedIn.accessToken, expiresIn: signedIn.expiresIn, customer: signedIn.customer });
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
        // Only a refused token ends the session; an outage leaves the cookies for the next try.
        if (error.status === 401 && error.reason === 'invalid_token') clearAuthCookies(cookies, cookieEnv);
        // A timeout is "outcome unknown" (Kart may have rotated the token), so it stays a 503 with the cookies kept and asks the browser to
        // retry in 2 s. Replaying the old refresh token within 60 s of its rotation returns the same new pair (KART-340 G2, ADR 0052 D5),
        // so recovery is only guaranteed inside that window; the browser retries on its own just once and only while it is still in it.
        // A replay after the window, or after the new token was used, makes Kart revoke the family.
        if (error.status === 0) return problemResponse(503, { code: 'unavailable' }, { 'Retry-After': String(REFRESH_RETRY_AFTER_S) });
        return passThrough(error);
      }
    },

    async signOut({ request, cookies }: RouteContext): Promise<Response> {
      const refreshToken = readRefreshToken(cookies, cookieEnv);
      // Without the production key there is no call to make; the shopper is still signed out here.
      if (refreshToken && !missingServerKey()) {
        try {
          await callKart<void>(defaultLocale, null, request, ROUTES.authSignOut, { method: 'POST', body: { refresh_token: refreshToken } satisfies KartRefreshBody });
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
