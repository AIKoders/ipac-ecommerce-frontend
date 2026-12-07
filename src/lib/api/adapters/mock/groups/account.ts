import type { Locale } from '@/i18n';
import type { StorefrontApi } from '../../../ports/storefront';
import { createMockContext } from '../context';
import { accountService } from '../services/account';
import { authService } from '../services/auth';
import { newsletterService } from '../services/newsletter';

/** The mock backend's account group. Nothing runs at import; the shared context is memoised per locale. */
export const create = (locale: Locale): Pick<StorefrontApi, 'auth' | 'account' | 'newsletter'> => {
  const context = createMockContext(locale);
  return {
    auth: authService(context),
    account: accountService(context),
    newsletter: newsletterService(),
  };
};
