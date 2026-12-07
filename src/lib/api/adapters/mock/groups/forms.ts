import type { Locale } from '@/i18n';
import type { StorefrontApi } from '../../../ports/storefront';
import { contactService } from '../services/contact';

/** The mock backend's forms group. Nothing runs at import; the shared context is memoised per locale. */
export const create = (_locale: Locale): Pick<StorefrontApi, 'contact'> => {
  return {
    contact: contactService(),
  };
};
