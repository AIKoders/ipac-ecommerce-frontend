import type { CheckoutOptions, DeliveryPolicy } from '../domain';

/** What the checkout offers. Placing the order is the orders port. */
export interface CheckoutPort {
  getOptions(): Promise<CheckoutOptions>;
  /** The free-delivery promo. Read at build time (the header), so it must work without a browser. */
  getDeliveryPolicy(): Promise<DeliveryPolicy>;
}
