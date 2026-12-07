import type { Locale } from '@/i18n';
import { env } from '@/config/env';
import { createKartClient } from './transport/client';
import { ROUTES } from './routes';

/**
 * PROVISIONAL browser-side session and cart reference, kept in localStorage
 * while the Kart adapter is a draft. The session-and-cookie design replaces it
 * (tokens never live in JS storage); it is deleted then.
 */

const SESSION_KEY = 'ipac.kart.session';
const CART_KEY = 'ipac.kart.cart';

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export interface StoredSession {
  accessToken: string;
  refreshToken: string;
}

export function createKartContext(locale: Locale) {
  const readSession = (): StoredSession | null => {
    try {
      return JSON.parse(storage()?.getItem(SESSION_KEY) ?? 'null') as StoredSession | null;
    } catch {
      return null;
    }
  };
  const writeSession = (session: StoredSession) => storage()?.setItem(SESSION_KEY, JSON.stringify(session));
  const clearSession = () => storage()?.removeItem(SESSION_KEY);

  const readCartRef = (): { id: string; token: string } | null => {
    try {
      return JSON.parse(storage()?.getItem(CART_KEY) ?? 'null') as { id: string; token: string } | null;
    } catch {
      return null;
    }
  };
  const clearCartRef = () => storage()?.removeItem(CART_KEY);

  const kart = createKartClient({
    baseUrl: env.apiUrl,
    key: env.kartKey,
    locale,
    auth: { accessToken: async () => readSession()?.accessToken ?? null },
    cartToken: () => readCartRef()?.token ?? null,
  });

  /** The guest's cart is created on first use and remembered by its token. */
  async function cartId(): Promise<string> {
    const existing = readCartRef();
    if (existing) return existing.id;
    const created = await kart.request<{ id: string; token: string }>(ROUTES.carts, { method: 'POST', body: {} });
    storage()?.setItem(CART_KEY, JSON.stringify({ id: created.id, token: created.token }));
    return created.id;
  }

  return { kart, cartId, readSession, writeSession, clearSession, clearCartRef };
}

export type KartContext = ReturnType<typeof createKartContext>;
