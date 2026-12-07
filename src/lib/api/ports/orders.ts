import type { Order, PlaceOrderInput } from '../domain';

export interface OrdersPort {
  /** Turns the cart into an order and empties it. Recurring lines become subscriptions. */
  placeOrder(input: PlaceOrderInput): Promise<Order>;
  getOrder(number: string): Promise<Order>;
}
