import type { Locale } from '@/i18n';
import type { StorefrontApi } from '../../ports/storefront';
import * as store from './groups/store';
import * as account from './groups/account';
import * as shop from './groups/shop';
import * as orders from './groups/orders';
import * as content from './groups/content';
import * as forms from './groups/forms';

/**
 * The Kart adapter: the same `StorefrontApi`, answered over HTTP.
 *
 * STATUS: provisional. Only the areas whose phase has landed are verified
 * against Kart; the rest still read Kart's responses through the generic
 * `mappers/legacy`. `routes.ts` holds every path in one place. The app picks
 * it group by group through composition; this whole-adapter form is for tests.
 */
export const createKartApi = (locale: Locale): StorefrontApi => ({
  ...store.create(locale),
  ...account.create(locale),
  ...shop.create(locale),
  ...orders.create(locale),
  ...content.create(locale),
  ...forms.create(locale),
});
