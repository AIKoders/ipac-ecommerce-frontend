import type { Locale } from '@/i18n';
import { createKartApi } from '../adapters/kart';
import { createMockApi } from '../adapters/mock';
import type { StorefrontApi } from '../ports/storefront';

/**
 * The only place that knows both adapters: it picks which one answers.
 *
 * `PUBLIC_API_MODE` selects a whole adapter, `mock` (fixtures and
 * localStorage) or `http` (Kart). It is read straight from `import.meta.env`
 * so the bundler sees a constant: the adapter that is not selected (and, for
 * the mock, its fixtures) is left out of the build.
 */
export const compose: (locale: Locale) => StorefrontApi = import.meta.env.PUBLIC_API_MODE === 'http' ? createKartApi : createMockApi;
