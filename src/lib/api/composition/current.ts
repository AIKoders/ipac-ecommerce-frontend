import type { Plan } from './plan';

/**
 * The plan this build runs, for the UI, the health check, the session routes
 * and the import guard in `index.ts`. It is its own module so those readers
 * name one small constant instead of reaching into `index.ts`; it does not keep
 * the adapters out of anything (`@/lib/api` loads composition either way).
 * Literal `import.meta.env` reads, like `index.ts`, so each is a constant.
 */
export const PLAN: Plan = {
  store: import.meta.env.PUBLIC_API_STORE === 'kart' ? 'kart' : 'mock',
  account: import.meta.env.PUBLIC_API_ACCOUNT === 'kart' ? 'kart' : 'mock',
  shop: import.meta.env.PUBLIC_API_SHOP === 'kart' ? 'kart' : 'mock',
  orders: import.meta.env.PUBLIC_API_ORDERS === 'kart' ? 'kart' : 'mock',
  content: import.meta.env.PUBLIC_API_CONTENT === 'kart' ? 'kart' : 'mock',
  forms: import.meta.env.PUBLIC_API_FORMS === 'kart' ? 'kart' : 'mock',
};
