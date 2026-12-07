import type { Locale } from '@/i18n';
import type { StorefrontApi } from '../../ports/storefront';
import { createMockContext } from './context';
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

/**
 * A backend in the browser: the catalog comes from fixtures, and carts,
 * sessions, orders and subscriptions are kept in localStorage. It implements
 * the same `StorefrontApi` the Kart adapter does, including the business rules
 * a real backend owns (volume pricing, the recurring discount, shipping, tax),
 * so the UI never computes a total on its own.
 */
export function createMockApi(locale: Locale): StorefrontApi {
  const context = createMockContext(locale);
  return {
    store: storeService(context),
    catalog: catalogService(context),
    content: contentService(context),
    cart: cartService(context),
    checkout: checkoutService(context),
    orders: ordersService(context),
    auth: authService(context),
    account: accountService(context),
    newsletter: newsletterService(),
    contact: contactService(),
  };
}
