import type { Locale } from '@/i18n';
import type { StorefrontApi } from '../../../ports/storefront';
import { createMockContext } from '../context';
import { cartService } from '../services/cart';
import { catalogService } from '../services/catalog';
import { checkoutService } from '../services/checkout';

export interface MockShopOptions {
  /** The account is on Kart: the cart is one-time only and checkout offers no net terms (see `cartService`). */
  detached?: boolean;
}

/** The mock backend's shop group. Nothing runs at import; the shared context is memoised per locale. */
export const create = (locale: Locale, { detached = false }: MockShopOptions = {}): Pick<StorefrontApi, 'catalog' | 'cart' | 'checkout'> => {
  const context = createMockContext(locale);
  return {
    catalog: catalogService(context),
    cart: cartService(context, { detached }),
    checkout: checkoutService(context, { detached }),
  };
};
