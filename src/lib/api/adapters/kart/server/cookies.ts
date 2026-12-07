/**
 * The cookies of the shopper's session, written only by the `/api/auth/*`
 * routes. Names and attributes are decided here, once:
 *
 * - refresh token: HttpOnly, Secure, SameSite=Strict, scoped to `/api/auth`, so
 *   the browser sends it to the refresh routes and nowhere else;
 * - access token: the same attributes, a few seconds shorter than the token
 *   itself. It exists only so a page load inside the token's life does not
 *   rotate the single-use refresh token (Kart has no grace window, so two
 *   quick navigations or tabs would burn it); the value is `<expiresAtMs>:<token>`;
 * - hint: a non-secret `ipac_signed_in=1` the page can read, so a visitor who
 *   never signed in costs no refresh call;
 * - guest cart token: HttpOnly, scoped to `/api`. Phase 0 only reads and clears
 *   it (verify forwards it so Kart merges the cart); writing it belongs to the
 *   cart phase.
 *
 * `__Secure-` and `Secure` are dropped in dev only, because localhost is plain HTTP.
 * A deletion repeats the attributes of the set: a browser ignores the removal
 * of a `__Secure-` cookie that does not say `Secure`.
 */

export interface CookieOptions {
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: 'strict' | 'lax';
  path?: string;
  maxAge?: number;
}

/** The part of Astro's `AstroCookies` the handlers use, so tests need no Astro runtime. */
export interface CookieJar {
  get(name: string): { value: string } | undefined;
  set(name: string, value: string, options?: CookieOptions): void;
  delete(name: string, options?: CookieOptions): void;
}

export interface CookieEnv {
  dev?: boolean;
  now?: () => number;
}

const GUEST_CART_MAX_AGE = 30 * 24 * 60 * 60;
const AUTH_PATH = '/api/auth';
const CART_PATH = '/api';
/** The access cookie dies this long before the token does, so a page never receives one about to expire. */
const ACCESS_MARGIN_SECONDS = 30;

const isDev = (env: CookieEnv): boolean => env.dev ?? Boolean(import.meta.env.DEV);

export function cookieNames(dev: boolean) {
  return {
    refresh: dev ? 'ipac_rt' : '__Secure-ipac_rt',
    access: dev ? 'ipac_at' : '__Secure-ipac_at',
    hint: 'ipac_signed_in',
    guestCart: dev ? 'ipac_ct' : '__Secure-ipac_ct',
  };
}

/** Seconds until Kart ends this sign-in for good, never below 1. */
const lifetime = (expiresAt: string, now: number): number => Math.max(1, Math.floor((Date.parse(expiresAt) - now) / 1000));

export function setSession(jar: CookieJar, tokens: { refreshToken: string; refreshExpiresAt: string }, env: CookieEnv = {}): void {
  const dev = isDev(env);
  const names = cookieNames(dev);
  const maxAge = lifetime(tokens.refreshExpiresAt, (env.now ?? Date.now)());
  jar.set(names.refresh, tokens.refreshToken, { httpOnly: true, secure: !dev, sameSite: 'strict', path: AUTH_PATH, maxAge });
  jar.set(names.hint, '1', { httpOnly: false, secure: !dev, sameSite: 'lax', path: '/', maxAge });
}

/** Keeps the access token for the rest of its life minus the margin; a token too short-lived to cache is not stored. */
export function setAccessToken(jar: CookieJar, token: string, expiresInSeconds: number, env: CookieEnv = {}): void {
  const dev = isDev(env);
  const name = cookieNames(dev).access;
  const maxAge = Math.floor(expiresInSeconds) - ACCESS_MARGIN_SECONDS;
  if (maxAge < 1) {
    clearAccessToken(jar, env);
    return;
  }
  const expiresAt = (env.now ?? Date.now)() + Math.floor(expiresInSeconds) * 1000;
  jar.set(name, `${expiresAt}:${token}`, { httpOnly: true, secure: !dev, sameSite: 'strict', path: AUTH_PATH, maxAge });
}

/** The cached access token and its seconds left, or null when absent, malformed or inside the margin. */
export function readAccessToken(jar: CookieJar, env: CookieEnv = {}): { token: string; expiresIn: number } | null {
  const raw = jar.get(cookieNames(isDev(env)).access)?.value;
  const split = raw?.indexOf(':') ?? -1;
  if (!raw || split < 1) return null;
  const expiresIn = Math.floor((Number(raw.slice(0, split)) - (env.now ?? Date.now)()) / 1000);
  const token = raw.slice(split + 1);
  return token && expiresIn > ACCESS_MARGIN_SECONDS ? { token, expiresIn } : null;
}

/** Drops the cached access token so the next refresh goes to Kart (the one it holds was refused). */
export function clearAccessToken(jar: CookieJar, env: CookieEnv = {}): void {
  const dev = isDev(env);
  jar.delete(cookieNames(dev).access, { httpOnly: true, secure: !dev, sameSite: 'strict', path: AUTH_PATH });
}

export const readRefreshToken = (jar: CookieJar, env: CookieEnv = {}): string | null => jar.get(cookieNames(isDev(env)).refresh)?.value || null;

export function clearAuthCookies(jar: CookieJar, env: CookieEnv = {}): void {
  const names = cookieNames(isDev(env));
  const dev = isDev(env);
  jar.delete(names.refresh, { httpOnly: true, secure: !dev, sameSite: 'strict', path: AUTH_PATH });
  clearAccessToken(jar, env);
  jar.delete(names.hint, { httpOnly: false, secure: !dev, sameSite: 'lax', path: '/' });
}

/** Inert in phase 0: nothing calls it until the cart goes through the proxy. */
export function setGuestCart(jar: CookieJar, token: string, env: CookieEnv = {}): void {
  const dev = isDev(env);
  jar.set(cookieNames(dev).guestCart, token, { httpOnly: true, secure: !dev, sameSite: 'strict', path: CART_PATH, maxAge: GUEST_CART_MAX_AGE });
}

export const readGuestCart = (jar: CookieJar, env: CookieEnv = {}): string | null => jar.get(cookieNames(isDev(env)).guestCart)?.value || null;

export const clearGuestCart = (jar: CookieJar, env: CookieEnv = {}): void =>
  jar.delete(cookieNames(isDev(env)).guestCart, { httpOnly: true, secure: !isDev(env), sameSite: 'strict', path: CART_PATH });
