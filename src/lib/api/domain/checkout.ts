import type { Money } from './common';
import type { FulfillmentMethod } from './cart';

/** What the checkout offers and what placing an order takes. */

export interface ShippingOption {
  method: FulfillmentMethod;
  amount: Money;
  /** ISO date the order is expected, when the method has one. */
  estimatedDate: string | null;
}

export type PaymentMethod = 'card' | 'net_terms';

export interface CheckoutOptions {
  shipping: ShippingOption[];
  payment: PaymentMethod[];
}

/** Null threshold means the backend offers no free-delivery promo. */
export interface DeliveryPolicy {
  freeDeliveryThreshold: Money | null;
}

export interface PlaceOrderInput {
  /** Required for guests; signed-in customers use the account's. */
  email?: string;
  phone?: string;
  fulfillmentMethod: FulfillmentMethod;
  shipTo: {
    company?: string;
    name?: string;
    line1?: string;
    city?: string;
    postalCode?: string;
    notes?: string;
  };
  payment: {
    method: PaymentMethod;
    /** Token from the payment provider's hosted fields. Card data never passes through the storefront. */
    token?: string;
    poNumber?: string;
  };
  /** Makes the request safe to retry (Kart: `Idempotency-Key`). */
  idempotencyKey: string;
}
