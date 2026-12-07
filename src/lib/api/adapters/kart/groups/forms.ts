import type { Locale } from '@/i18n';
import type { StorefrontApi } from '../../../ports/storefront';
import { createKartContext } from '../context';
import { contactService } from '../services/contact';

/** The Kart backend's forms group. Nothing runs at import; the session and guest-cart reference are shared across groups. */
export const create = (locale: Locale): Pick<StorefrontApi, 'contact'> => {
  const context = createKartContext(locale);
  return {
    contact: contactService(context),
  };
};
