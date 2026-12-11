import type { Locale } from '@/i18n';
import type { StorefrontApi } from '../../../ports/storefront';
import { createKartContext } from '../context';
import { storeService } from '../services/store';

/** The Kart backend's store group. Nothing runs at import; the session and guest-cart reference are shared across groups. */
export const create = (locale: Locale): Pick<StorefrontApi, 'store'> => {
  const context = createKartContext(locale);
  return {
    store: storeService(context),
  };
};
