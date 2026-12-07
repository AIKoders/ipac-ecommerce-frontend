import type { AccountPort } from './account';
import type { AuthPort } from './auth';
import type { CartPort } from './cart';
import type { CatalogPort } from './catalog';
import type { CheckoutPort } from './checkout';
import type { ContactPort } from './contact';
import type { ContentPort } from './content';
import type { NewsletterPort } from './newsletter';
import type { OrdersPort } from './orders';
import type { StorePort } from './store';

/**
 * The port between the storefront and its backend. Pages, islands and stores
 * depend on this interface only; `getApi()` decides which adapter answers.
 *
 * An instance is bound to one locale, the way an HTTP client is bound to one
 * `Accept-Language`. Every method rejects with `ApiError` (see domain/errors.ts).
 *
 * Catalog, content, store settings, `checkout.getDeliveryPolicy` and
 * `orders.getRecurringPolicy` are also read while the site builds, so those
 * methods must work without a browser. Everything else is called from
 * the browser on behalf of one shopper.
 */
export interface StorefrontApi {
  store: StorePort;
  catalog: CatalogPort;
  content: ContentPort;
  cart: CartPort;
  checkout: CheckoutPort;
  orders: OrdersPort;
  auth: AuthPort;
  account: AccountPort;
  newsletter: NewsletterPort;
  contact: ContactPort;
}
