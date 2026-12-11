import type { Locale } from '@/i18n';
import type { StorefrontApi } from '../../../ports/storefront';
import { createKartContext } from '../context';
import { ordersService } from '../services/orders';

/** The Kart backend's orders group. Nothing runs at import; the session and guest-cart reference are shared across groups. */
/** Takes the same options as the mock group (composition calls both the same way) and ignores them: detached mode is a mock concern. */
export const create = (locale: Locale, _options: { detached?: boolean } = {}): Pick<StorefrontApi, 'orders'> => {
  const context = createKartContext(locale);
  return {
    orders: ordersService(context),
  };
};
