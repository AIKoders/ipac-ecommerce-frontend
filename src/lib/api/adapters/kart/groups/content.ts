import type { Locale } from '@/i18n';
import type { StorefrontApi } from '../../../ports/storefront';
import { createKartContext } from '../context';
import { contentService } from '../services/content';

/** The Kart backend's content group. Nothing runs at import; the session and guest-cart reference are shared across groups. */
export const create = (locale: Locale): Pick<StorefrontApi, 'content'> => {
  const context = createKartContext(locale);
  return {
    content: contentService(context),
  };
};
