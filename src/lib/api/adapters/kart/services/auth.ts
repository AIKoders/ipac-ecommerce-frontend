/**
 * The Kart adapter's auth port: the email-code sign-in against Kart, storing
 * the tokens the transport sends with later requests.
 */
import type { AuthPort } from '../../../ports/auth';
import { ApiError } from '../../../domain';
import type { Session } from '../../../domain';
import { adapt } from '../mappers/legacy';
import { ROUTES } from '../routes';
import type { KartContext } from '../state';

export const authService = ({ kart, readSession, writeSession, clearSession }: KartContext): AuthPort => ({
  async getSession() {
    if (!readSession()) return null;
    try {
      return { customer: adapt.resource<Session['customer']>(await kart.request(ROUTES.me)) };
    } catch (error) {
      if (error instanceof ApiError && error.code === 'unauthenticated') {
        clearSession();
        return null;
      }
      throw error;
    }
  },
  requestCode: (email) => kart.request<void>(ROUTES.authRequestCode, { method: 'POST', body: { email } }),
  async verifyCode(email, code) {
    const result = await kart.request<{ access_token: string; refresh_token: string; customer: unknown }>(ROUTES.authVerifyCode, { method: 'POST', body: { email, code } });
    writeSession({ accessToken: result.access_token, refreshToken: result.refresh_token });
    return { customer: adapt.resource<Session['customer']>(result.customer) };
  },
  async signOut() {
    try {
      await kart.request<void>(ROUTES.authSignOut, { method: 'POST', body: { refresh_token: readSession()?.refreshToken } });
    } finally {
      clearSession();
    }
  },
});
