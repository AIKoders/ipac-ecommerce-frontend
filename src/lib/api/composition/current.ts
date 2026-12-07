import type { Plan } from './plan';

/**
 * The plan this build runs, for the UI, the health check and the session
 * routes. Kept apart from `index.ts` so reading it does not pull the adapters
 * in. Literal `import.meta.env` reads, like `index.ts`, so each is a constant.
 */
export const PLAN: Plan = {
  store: import.meta.env.PUBLIC_API_STORE === 'kart' ? 'kart' : 'mock',
  account: import.meta.env.PUBLIC_API_ACCOUNT === 'kart' ? 'kart' : 'mock',
  shop: import.meta.env.PUBLIC_API_SHOP === 'kart' ? 'kart' : 'mock',
  orders: import.meta.env.PUBLIC_API_ORDERS === 'kart' ? 'kart' : 'mock',
  content: import.meta.env.PUBLIC_API_CONTENT === 'kart' ? 'kart' : 'mock',
  forms: import.meta.env.PUBLIC_API_FORMS === 'kart' ? 'kart' : 'mock',
};
