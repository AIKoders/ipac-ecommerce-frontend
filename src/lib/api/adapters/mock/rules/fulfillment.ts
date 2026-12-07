import type { FulfillmentMethod, OrderLine, Totals } from '../../../domain';
import { CURRENCY, store } from '../catalog-data';

/**
 * Shipping and tax: the business rules a backend owns, so the UI never
 * computes a total. Amounts are integer minor units.
 */

export interface RawTotals {
  subtotal: number;
  shipping: number;
  tax: number;
  total: number;
}

export const money = (amount: number) => ({ amount, currency: CURRENCY });

export function shippingAmount(method: FulfillmentMethod, subtotal: number, hasItems: boolean): number {
  if (!hasItems) return 0;
  if (method === 'local_delivery') return subtotal >= store.freeDeliveryThreshold ? 0 : store.shippingRates.local_delivery;
  return store.shippingRates[method];
}

export function totalsFor(lines: OrderLine[], method: FulfillmentMethod): { totals: Totals; raw: RawTotals } {
  const subtotal = lines.reduce((sum, line) => sum + line.lineTotal.amount, 0);
  const shipping = shippingAmount(method, subtotal, lines.length > 0);
  const tax = Math.round(subtotal * store.taxRate);
  const raw = { subtotal, shipping, tax, total: subtotal + shipping + tax };
  return { raw, totals: { subtotal: money(subtotal), shipping: money(shipping), tax: money(tax), total: money(raw.total) } };
}
