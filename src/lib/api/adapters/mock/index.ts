import type { Locale } from '@/i18n';
import type { StorefrontApi } from '../../ports/storefront';
import * as store from './groups/store';
import * as account from './groups/account';
import * as shop from './groups/shop';
import * as orders from './groups/orders';
import * as content from './groups/content';
import * as forms from './groups/forms';

/**
 * A backend in the browser: the catalog comes from fixtures, and carts,
 * sessions, orders and subscriptions are kept in localStorage. It implements
 * the same `StorefrontApi` the Kart adapter does, including the business rules
 * a real backend owns (volume pricing, the recurring discount, shipping, tax),
 * so the UI never computes a total on its own. The app picks it group by group
 * through composition; this whole-adapter form is for tests.
 */
export const createMockApi = (locale: Locale): StorefrontApi => ({
  ...store.create(locale),
  ...account.create(locale),
  ...shop.create(locale),
  ...orders.create(locale),
  ...content.create(locale),
  ...forms.create(locale),
});
