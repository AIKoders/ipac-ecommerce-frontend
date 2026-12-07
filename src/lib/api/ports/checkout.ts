import type { CheckoutOptions } from '../domain';

/** What the checkout offers. Placing the order is the orders port. */
export interface CheckoutPort {
  getOptions(): Promise<CheckoutOptions>;
}
