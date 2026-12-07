import type { Locale } from '@/i18n';
import type { StorefrontApi } from '../../../ports/storefront';
import { createMockContext } from '../context';
import { contentService } from '../services/content';

/** The mock backend's content group. Nothing runs at import; the shared context is memoised per locale. */
export const create = (locale: Locale): Pick<StorefrontApi, 'content'> => {
  const context = createMockContext(locale);
  return {
    content: contentService(context),
  };
};
