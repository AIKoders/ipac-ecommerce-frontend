import type { Locale } from '@/i18n';
import type { StorefrontApi } from '../../../ports/storefront';
import { createMockContext } from '../context';
import { storeService } from '../services/store';

/** The mock backend's store group. Nothing runs at import; the shared context is memoised per locale. */
export const create = (locale: Locale): Pick<StorefrontApi, 'store'> => {
  const context = createMockContext(locale);
  return {
    store: storeService(context),
  };
};
