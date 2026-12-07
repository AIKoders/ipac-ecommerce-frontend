import type { Locale } from '@/i18n';
import type { StorefrontApi } from '../../ports/storefront';
import { accountService } from './services/account';
import { authService } from './services/auth';
import { cartService } from './services/cart';
import { catalogService } from './services/catalog';
import { checkoutService } from './services/checkout';
import { contactService } from './services/contact';
import { contentService } from './services/content';
import { newsletterService } from './services/newsletter';
import { ordersService } from './services/orders';
import { storeService } from './services/store';
import { createKartContext } from './context';

/**
 * The Kart adapter: the same `StorefrontApi`, answered over HTTP.
 *
 * STATUS: provisional. Only the areas whose phase has landed are verified
 * against Kart; the rest still read Kart's responses through the generic
 * `mappers/legacy`. `routes.ts` holds every path in one place.
 */
export function createKartApi(locale: Locale): StorefrontApi {
  const context = createKartContext(locale);
  return {
    store: storeService(context),
    catalog: catalogService(context),
    content: contentService(context),
    cart: cartService(context),
    checkout: checkoutService(context),
    orders: ordersService(context),
    auth: authService(context, locale),
    account: accountService(context),
    newsletter: newsletterService(context),
    contact: contactService(context),
  };
}
