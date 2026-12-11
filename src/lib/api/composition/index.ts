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
import { PLAN } from './current';
import { validatePlan } from './plan';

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
/**
 * Refuses, at import, a plan the config check should already have stopped:
 * this runs in the bundle that was actually built, so it also catches a value
 * Vite inlined that astro.config.ts did not see. Pure, and it pulls in no adapter.
 *
 * The URL and key are read only when some group is on Kart: the six literals
 * fold to `false` in an all-mock build, so the minifier drops the branch and
 * the two values never reach the client chunk (this module is the public door).
 */
const anyKart =
  import.meta.env.PUBLIC_API_STORE === 'kart' ||
  import.meta.env.PUBLIC_API_ACCOUNT === 'kart' ||
  import.meta.env.PUBLIC_API_SHOP === 'kart' ||
  import.meta.env.PUBLIC_API_ORDERS === 'kart' ||
  import.meta.env.PUBLIC_API_CONTENT === 'kart' ||
  import.meta.env.PUBLIC_API_FORMS === 'kart';
const problems = validatePlan(PLAN, anyKart ? { PUBLIC_API_URL: import.meta.env.PUBLIC_API_URL, PUBLIC_KART_KEY: import.meta.env.PUBLIC_KART_KEY } : {});
if (problems.length) throw new Error(`API plan: ${problems.join('; ')}`);

const store = import.meta.env.PUBLIC_API_STORE === 'kart' ? kartStore : mockStore;
const account = import.meta.env.PUBLIC_API_ACCOUNT === 'kart' ? kartAccount : mockAccount;
const shop = import.meta.env.PUBLIC_API_SHOP === 'kart' ? kartShop : mockShop;
const orders = import.meta.env.PUBLIC_API_ORDERS === 'kart' ? kartOrders : mockOrders;
const content = import.meta.env.PUBLIC_API_CONTENT === 'kart' ? kartContent : mockContent;
const forms = import.meta.env.PUBLIC_API_FORMS === 'kart' ? kartForms : mockForms;

export const compose = (locale: Locale): StorefrontApi => ({
  ...store.create(locale),
  ...account.create(locale),
  // Same literal as orders below: with the account on Kart the mock cart treats every line as one-time.
  ...shop.create(locale, { detached: import.meta.env.PUBLIC_API_ACCOUNT === 'kart' }),
  // The mock keeps no customer of its own while the account is on Kart (see mock/services/orders.ts); a literal, like the picks above.
  ...orders.create(locale, { detached: import.meta.env.PUBLIC_API_ACCOUNT === 'kart' }),
  ...content.create(locale),
  ...forms.create(locale),
});
