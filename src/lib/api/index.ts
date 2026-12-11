import type { Locale } from '@/i18n';
import { compose } from './composition';
import { PLAN } from './composition/current';
import type { StorefrontApi } from './ports/storefront';

/**
 * The storefront's only public door to its data.
 *
 *   const api = getApi(locale);
 *   const product = await api.catalog.getProduct(handle);
 *
 * Pages, islands and stores import from `@/lib/api` and nothing deeper, so
 * moving to the real backend is a change of environment variables. (The
 * server-only door, `@/lib/api/server`, is for `src/pages/api` and the
 * middleware.)
 */
const instances = new Map<Locale, StorefrontApi>();

export function getApi(locale: Locale): StorefrontApi {
  let api = instances.get(locale);
  if (!api) {
    api = compose(locale);
    instances.set(locale, api);
  }
  return api;
}

/** Which backend answers each group in this build (`mock` or `kart`). */
export const apiPlan = PLAN;
export { planStatus } from './composition/plan';
export type { Backend, Group, Plan } from './composition/plan';
export type { StorefrontApi } from './ports/storefront';
export * from './domain';
