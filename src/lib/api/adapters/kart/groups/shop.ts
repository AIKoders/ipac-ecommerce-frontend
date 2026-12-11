import type { Locale } from '@/i18n';
import type { StorefrontApi } from '../../../ports/storefront';
import { createKartContext } from '../context';
import { cartService } from '../services/cart';
import { catalogService } from '../services/catalog';
import { checkoutService } from '../services/checkout';

/** The Kart backend's shop group. Takes the mock group's options and ignores them: detached mode is a mock concern. Nothing runs at import; the session and guest-cart reference are shared across groups. */
export const create = (locale: Locale, _options: { detached?: boolean } = {}): Pick<StorefrontApi, 'catalog' | 'cart' | 'checkout'> => {
  const context = createKartContext(locale);
  return {
    catalog: catalogService(context),
    cart: cartService(context),
    checkout: checkoutService(context),
  };
};
