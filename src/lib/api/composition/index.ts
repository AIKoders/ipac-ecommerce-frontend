import type { Locale } from '@/i18n';
import * as kartAccount from '../adapters/kart/groups/account';
import * as kartContent from '../adapters/kart/groups/content';
import * as kartForms from '../adapters/kart/groups/forms';
import * as kartOrders from '../adapters/kart/groups/orders';
import * as kartShop from '../adapters/kart/groups/shop';
import * as kartStore from '../adapters/kart/groups/store';
import * as mockAccount from '../adapters/mock/groups/account';
import * as mockContent from '../adapters/mock/groups/content';
import * as mockForms from '../adapters/mock/groups/forms';
import * as mockOrders from '../adapters/mock/groups/orders';
import * as mockShop from '../adapters/mock/groups/shop';
import * as mockStore from '../adapters/mock/groups/store';
import type { StorefrontApi } from '../ports/storefront';

/**
 * The only place that knows both adapters: it picks, group by group, which one
 * answers (see `plan.ts` for the groups and the rules between them).
 *
 * Each comparison is a literal `import.meta.env.PUBLIC_API_<GROUP>` at module
 * top level. The bundler replaces it with a constant, so the adapter a group
 * does not use (and, for the mock, its fixtures) is left out of the build. Do
 * not read these through `config/env.ts` or a loop: that hides the constant.
 * Unset means mock; astro.config.ts rejects plans the build cannot honour.
 */
const store = import.meta.env.PUBLIC_API_STORE === 'kart' ? kartStore : mockStore;
const account = import.meta.env.PUBLIC_API_ACCOUNT === 'kart' ? kartAccount : mockAccount;
const shop = import.meta.env.PUBLIC_API_SHOP === 'kart' ? kartShop : mockShop;
const orders = import.meta.env.PUBLIC_API_ORDERS === 'kart' ? kartOrders : mockOrders;
const content = import.meta.env.PUBLIC_API_CONTENT === 'kart' ? kartContent : mockContent;
const forms = import.meta.env.PUBLIC_API_FORMS === 'kart' ? kartForms : mockForms;

export const compose = (locale: Locale): StorefrontApi => ({
  ...store.create(locale),
  ...account.create(locale),
  ...shop.create(locale),
  ...orders.create(locale),
  ...content.create(locale),
  ...forms.create(locale),
});
