import type { Media, Money } from './common';
import type { FulfillmentMethod, Totals } from './cart';

/** Placed orders. */

export type OrderStatus = 'open' | 'completed' | 'canceled';
export type PaymentStatus = 'pending' | 'paid' | 'on_terms';
export type FulfillmentStatus = 'pending' | 'in_progress' | 'out_for_delivery' | 'delivered';

export interface OrderLine {
  productId: string;
  variantId: string;
  handle: string;
  title: string;
  variantTitle: string | null;
  image: Media;
  quantity: number;
  unitPrice: Money;
  lineTotal: Money;
  intervalWeeks: number | null;
}

export interface Order {
  id: string;
  /** The number people see: "IP-48263". */
  number: string;
  placedAt: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  fulfillment: {
    method: FulfillmentMethod;
    status: FulfillmentStatus;
    estimatedDate: string | null;
  };
  lines: OrderLine[];
  itemCount: number;
  totals: Totals;
  email: string | null;
  hasRecurring: boolean;
  /** Placed without an account. */
  guest: boolean;
}

/** The recurring-delivery offer. A backend without one answers null and the storefront hides recurring. */
export interface RecurringPolicy {
  discountPercent: number;
  intervalWeeks: number[];
  defaultIntervalWeeks: number;
}
