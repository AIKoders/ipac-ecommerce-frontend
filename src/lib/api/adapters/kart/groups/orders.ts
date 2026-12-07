import type { Locale } from '@/i18n';
import type { StorefrontApi } from '../../../ports/storefront';
import { createKartContext } from '../context';
import { ordersService } from '../services/orders';

/** The Kart backend's orders group. Nothing runs at import; the session and guest-cart reference are shared across groups. */
export const create = (locale: Locale): Pick<StorefrontApi, 'orders'> => {
  const context = createKartContext(locale);
  return {
    orders: ordersService(context),
  };
};
