/**
 * What every Kart service shares: one client wired to the browser session and
 * the in-memory guest-cart reference. Everything is injectable so tests (and,
 * later, server renders) can supply their own fetch, session and cart ref.
 */
import { env } from '@/config/env';
import type { Locale } from '@/i18n';
import { isApiError } from '../../domain';
import { ROUTES } from './routes';
import { cartRoute, createCartRef, type CartRefStore } from './transport/cart-ref';
import { createKartClient } from './transport/client';
import { browserSession, type Session } from './transport/session';
import type { KartChannel } from './types/store';

export interface KartContextDeps {
  baseUrl?: string;
  key?: string;
  fetch?: typeof globalThis.fetch;
  session?: Session;
  cartRef?: CartRefStore;
  /** Where `/channel` answers are remembered. Default: shared per page, unless `fetch` is injected (then private). */
  channels?: ChannelCache;
}

export type ChannelCache = Map<Locale, { at: number; promise: Promise<KartChannel> }>;

/** Short, so a long-running server still notices a store edit; long enough that one page build asks once. */
const CHANNEL_TTL_MS = 60_000;
const sharedChannels: ChannelCache = new Map();

/** One reference per page, shared by every locale's API instance. */
let sharedCartRef: CartRefStore | null = null;

export function createKartContext(locale: Locale, deps: KartContextDeps = {}) {
  const session = deps.session ?? browserSession();
  const cartRef = deps.cartRef ?? (sharedCartRef ??= createCartRef());

  const kart = createKartClient({
    baseUrl: deps.baseUrl ?? env.apiUrl,
    key: deps.key ?? env.kartKey,
    locale,
    fetch: deps.fetch,
    auth: {
      accessToken: () => session.accessToken(),
      refresh: (refused) => session.forceRefresh(refused),
      onSignedOut: () => {
        session.clear();
        cartRef.drop();
      },
    },
    cartToken: () => cartRef.token(session.signedIn()),
  });

  /**
   * The channel, fetched once per cache entry: the store and shop groups each
   * have their own context, and a page needs the channel for both settings and
   * the delivery policy. A rejected request is dropped so the next call retries.
   */
  const channels = deps.channels ?? (deps.fetch ? new Map() : sharedChannels);
  function channel(): Promise<KartChannel> {
    const hit = channels.get(locale);
    if (hit && Date.now() - hit.at < CHANNEL_TTL_MS) return hit.promise;
    const promise = kart.request<KartChannel>(ROUTES.settings);
    channels.set(locale, { at: Date.now(), promise });
    promise.catch(() => {
      if (channels.get(locale)?.promise === promise) channels.delete(locale);
    });
    return promise;
  }

  /**
   * The id of the cart a write should use (PROVISIONAL until the cart phase).
   * A shopper has one cart at `/carts/mine`; a guest's is created on first use
   * and remembered by its token, in memory only.
   */
  async function cartId(): Promise<string> {
    const signedIn = session.signedIn();
    const route = cartRoute(signedIn, cartRef.get());
    if (route.kind === 'guest') return route.id;
    if (route.kind === 'mine') {
      try {
        return (await kart.request<{ id: string }>(ROUTES.cartMine)).id;
      } catch (error) {
        if (!isApiError(error) || error.code !== 'not_found') throw error;
      }
    }
    const created = await kart.request<{ token: string; cart: { id: string } }>(ROUTES.carts, { method: 'POST', body: {} });
    if (!signedIn) cartRef.set({ id: created.cart.id, token: created.token });
    return created.cart.id;
  }

  return { kart, session, cartRef, cartId, channel, clearCartRef: () => cartRef.drop() };
}

export type KartContext = ReturnType<typeof createKartContext>;
