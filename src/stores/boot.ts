import type { Locale } from '@/i18n';
import { loadCart } from './cart';
import { getApi } from '@/lib/api';
import { $session, loadSession } from './session';

/**
 * Loads the shopper's cart and session once per page, whichever island mounts
 * first, and keeps them fresh when the page comes back from the back/forward
 * cache or another tab changes them (the mock through `storage`, Kart through
 * the session's broadcast, `auth.watch`).
 */
let booted = false;

export function boot(locale: Locale): void {
  if (booted || typeof window === 'undefined') return;
  booted = true;
  const refresh = () => {
    void loadCart(locale);
    void loadSession(locale);
  };
  refresh();
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) refresh();
  });
  window.addEventListener('storage', refresh);
  // Once per page: a sign-in or sign-out in another tab reaches the store without a reload.
  getApi(locale).auth.watch((session) => $session.set(session));
}
