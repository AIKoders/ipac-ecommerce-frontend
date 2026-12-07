import type { Plan } from './plan';

/**
 * Checks that only the config load runs (astro.config.ts imports this module,
 * nothing else does). They live apart from `plan.ts` because the browser
 * bundle imports `plan.ts` through the public door, and a server-key rule has
 * no business shipping to it: no value would leak, but the variable name and
 * its policy would.
 */

/**
 * The store server key (KART-340 G1). A key that is SET must be an `sk_` one,
 * in any environment, so a malformed value fails the build instead of causing
 * 500s at runtime. It is REQUIRED only in production with the account on Kart:
 * without it every shopper would share the publishable key's rate-limit bucket.
 * Names only in the messages, never the value.
 */
export function validateServerKey(plan: Plan, env: Record<string, unknown>): string[] {
  const key = env.KART_SERVER_KEY;
  const isSet = typeof key === 'string' && key !== '';
  if (isSet && !key.startsWith('sk_')) return ['KART_SERVER_KEY must be a store server key starting with sk_ (KART-340 G1)'];
  const production = env.PUBLIC_APP_ENV === 'production' || env.VERCEL_ENV === 'production';
  if (production && plan.account === 'kart' && !isSet) return ['KART_SERVER_KEY (a store server key starting with sk_) is required in production while the account group is on Kart (KART-340 G1)'];
  return [];
}
