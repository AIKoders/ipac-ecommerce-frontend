import type { Media, Money } from './common';

/** The shopper's cart, as the backend prices it. */

export type FulfillmentMethod = 'local_delivery' | 'pickup' | 'shipping';

export interface CartLine {
  id: string;
  productId: string;
  variantId: string;
  handle: string;
  title: string;
  variantTitle: string | null;
  unitLabel: string;
  image: Media;
  quantity: number;
  /** After volume tiers and the recurring discount. */
  unitPrice: Money;
  lineTotal: Money;
  /** Weeks between deliveries when the line is a recurring order; null for a one-time purchase. */
  intervalWeeks: number | null;
}

export interface Totals {
  subtotal: Money;
  shipping: Money;
  tax: Money;
  total: Money;
}

export interface Cart {
  id: string;
  lines: CartLine[];
  /** Units, not lines. */
  itemCount: number;
  fulfillmentMethod: FulfillmentMethod;
  totals: Totals;
  freeDelivery: {
    threshold: Money;
    remaining: Money;
    /** 0 to 1. */
    progress: number;
  };
  hasRecurring: boolean;
}

export interface AddLineInput {
  variantId: string;
  quantity: number;
  intervalWeeks?: number | null;
}
