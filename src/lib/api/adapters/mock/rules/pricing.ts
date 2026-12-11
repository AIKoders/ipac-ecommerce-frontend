import type { PriceTier } from '../../../domain';

/**
 * The mock catalog's volume pricing. A real backend owns its price tiers, so
 * this lives with the mock and not in `lib/pricing`.
 */

/** The standard volume ladder of the catalog: 5% off from 5 cases, 10% off from 10. */
export const VOLUME_LADDER = [
  { minQuantity: 1, factor: 1 },
  { minQuantity: 5, factor: 0.95 },
  { minQuantity: 10, factor: 0.9 },
] as const;

export const tiersFromBase = (amount: number, currency: string): PriceTier[] =>
  VOLUME_LADDER.map(({ minQuantity, factor }) => ({ minQuantity, price: { amount: Math.round(amount * factor), currency } }));
