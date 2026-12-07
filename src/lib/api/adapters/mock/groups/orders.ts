import type { Locale } from '@/i18n';
import type { StorefrontApi } from '../../../ports/storefront';
import { createMockContext } from '../context';
import { ordersService } from '../services/orders';

/** The mock backend's orders group. Nothing runs at import; the shared context is memoised per locale. */
export const create = (locale: Locale): Pick<StorefrontApi, 'orders'> => {
  const context = createMockContext(locale);
  return {
    orders: ordersService(context),
  };
};
