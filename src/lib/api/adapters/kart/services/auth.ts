/**
 * The Kart adapter's auth port, browser side. Requesting a code goes straight
 * to Kart (its per-IP limits must see the shopper, not Vercel's egress);
 * verifying and signing out go through the storefront's `/api/auth/*` routes,
 * which hold the refresh token in an httpOnly cookie. The access token stays
 * in memory (`transport/session`).
 */
import type { AuthPort } from '../../../ports/auth';
import type { Customer } from '../../../domain';
import { ROUTES } from '../routes';
import type { KartContext } from '../context';
import { postBff } from '../transport/bff';
import type { KartEmailCodeBody } from '../types/auth';

interface Verified {
  accessToken: string;
  expiresIn: number;
  customer: Customer;
}

export const authService = ({ kart, session, cartRef }: KartContext, locale: string, doFetch?: typeof globalThis.fetch): AuthPort => ({
  async getSession() {
    // No hint cookie means nobody signed in here: skip the refresh round trip.
    if (!session.signedIn()) return null;
    // The refresh answer carries the customer (cookie-cached on the server), so no GET /me: a page view costs Kart nothing.
    if (!(await session.accessToken())) return null;
    const customer = session.customer();
    return customer ? { customer } : null;
  },
  async requestCode(email) {
    const body: KartEmailCodeBody = { email, locale };
    await kart.request<void>(ROUTES.authRequestCode, { method: 'POST', body });
  },
  async verifyCode(email, code) {
    const verified = await postBff<Verified>('/api/auth/verify', { email, code, locale }, doFetch);
    session.setToken(verified.accessToken, verified.expiresIn, verified.customer);
    // KART-337: the guest cart was merged or adopted by the sign-in.
    cartRef.drop();
    return { customer: verified.customer };
  },
  watch: (listener) => session.subscribe((customer) => listener(customer ? { customer } : null)),
  async signOut() {
    try {
      await postBff<void>('/api/auth/sign-out', {}, doFetch);
    } finally {
      session.clear();
      cartRef.drop();
    }
  },
});
