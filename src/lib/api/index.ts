import type { Locale } from '@/i18n';
import { compose } from './composition';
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

export type { StorefrontApi } from './ports/storefront';
export * from './domain';
