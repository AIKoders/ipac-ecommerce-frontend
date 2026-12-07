import type { StorefrontApi } from '../ports/storefront';

/**
 * Which backend answers each group of ports, and which plans are allowed.
 *
 * Pure on purpose: astro.config.ts imports it before any alias or
 * `import.meta.env` exists, so it takes the environment as an argument and
 * imports types only. composition/index.ts makes the same choice with literal
 * `import.meta.env.PUBLIC_API_<GROUP>` reads (the bundler needs a constant to
 * drop the unused adapter). A test keeps the two in step, but test/ is
 * git-excluded and runs only on a developer's machine, so the real backstop is
 * the guard at the top of composition/index.ts, which validates the plan that
 * build actually inlined.
 */

/**
 * Groups of ports that are switched to Kart together. The account port is
 * split: order history and subscriptions are on the orders port and reorder is
 * `cart.addLines`, so `account` can enter KART_READY by itself once its Kart
 * leg is recorded.
 */
export const GROUPS = ['store', 'account', 'shop', 'orders', 'content', 'forms'] as const;
export type Group = (typeof GROUPS)[number];
export type Backend = 'mock' | 'kart';
export type Plan = Record<Group, Backend>;

export const PORT_GROUP = {
  store: 'store',
  auth: 'account',
  account: 'account',
  newsletter: 'account',
  catalog: 'shop',
  cart: 'shop',
  checkout: 'shop',
  orders: 'orders',
  content: 'content',
  contact: 'forms',
} as const satisfies Record<keyof StorefrontApi, Group>;

/**
 * Groups verified against Kart. A group goes in only when its Kart contract
 * leg has no todo and passes; until then the build refuses to send it there.
 */
export const KART_READY: readonly Group[] = ['store', 'account'];

/** A group on Kart drags others with it. */
export const REQUIRES: readonly { if: Group; then: readonly Group[]; why: string }[] = [
  { if: 'shop', then: ['account', 'orders'], why: 'sign-in merges the guest cart and an order is placed from that cart, so the three move together' },
  { if: 'orders', then: ['shop', 'account'], why: 'sign-in merges the guest cart and an order is placed from that cart, so the three move together' },
];

export const variable = (group: Group): string => `PUBLIC_API_${group.toUpperCase()}`;

/** `mock` when every group is mock, else `kart`; `configured` is false when a group is on Kart but no API address is set. */
export function planStatus(plan: Plan, apiUrl: string): { mode: Backend; configured: boolean } {
  const mode: Backend = GROUPS.some((group) => plan[group] === 'kart') ? 'kart' : 'mock';
  return { mode, configured: mode === 'mock' || apiUrl.trim() !== '' };
}

export function readPlan(env: Record<string, unknown>): Plan {
  const plan = {} as Plan;
  for (const group of GROUPS) plan[group] = env[variable(group)] === 'kart' ? 'kart' : 'mock';
  return plan;
}

/** Empty means the plan is allowed; otherwise each entry is one reason it is not. */
export function validatePlan(plan: Plan, env: Record<string, unknown>, ready: readonly Group[] = KART_READY): string[] {
  const problems: string[] = [];
  if (env.PUBLIC_API_MODE === 'http') {
    problems.push('PUBLIC_API_MODE is retired; set PUBLIC_API_<GROUP>=kart for each group (store, account, shop, orders, content, forms)');
  }
  if (GROUPS.some((group) => plan[group] === 'kart')) {
    // Names only: a value, the publishable key above all, never goes into a message.
    for (const name of ['PUBLIC_API_URL', 'PUBLIC_KART_KEY']) {
      const value = env[name];
      if (typeof value !== 'string' || value.trim() === '') problems.push(`${name} is required while any group is on Kart`);
    }
  }
  // The sign-in routes send the server key to Kart; a production deploy on the publishable key would share one rate-limit bucket for every shopper (KART-340 G1).
  const production = env.PUBLIC_APP_ENV === 'production' || env.VERCEL_ENV === 'production';
  if (production && plan.account === 'kart') {
    const key = env.KART_SERVER_KEY;
    // Never echo the value: only that it is missing or malformed.
    if (typeof key !== 'string' || !key.startsWith('sk_')) problems.push('KART_SERVER_KEY (a store server key starting with sk_) is required in production while the account group is on Kart (KART-340 G1)');
  }
  for (const group of GROUPS) {
    if (plan[group] === 'kart' && !ready.includes(group)) {
      problems.push(`${variable(group)}=kart: the ${group} group is not verified against Kart yet (KART_READY)`);
    }
  }
  for (const rule of REQUIRES) {
    if (plan[rule.if] !== 'kart') continue;
    for (const needed of rule.then) {
      if (plan[needed] !== 'kart') problems.push(`${variable(rule.if)}=kart needs ${variable(needed)}=kart: ${rule.why}`);
    }
  }
  return problems;
}
