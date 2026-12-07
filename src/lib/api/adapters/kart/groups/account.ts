import type { Locale } from '@/i18n';
import type { StorefrontApi } from '../../../ports/storefront';
import { createKartContext } from '../context';
import { accountService } from '../services/account';
import { authService } from '../services/auth';
import { newsletterService } from '../services/newsletter';

/** The Kart backend's account group. Nothing runs at import; the session and guest-cart reference are shared across groups. */
export const create = (locale: Locale): Pick<StorefrontApi, 'auth' | 'account' | 'newsletter'> => {
  const context = createKartContext(locale);
  return {
    auth: authService(context, locale),
    account: accountService(context),
    newsletter: newsletterService(context),
  };
};
