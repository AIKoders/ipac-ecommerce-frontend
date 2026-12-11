/**
 * The orders port: placing an order, reading it back, and the signed-in
 * shopper's order history and recurring schedules.
 */
import type { Order, OrderStatus, PlaceOrderInput, RecurringPolicy, Subscription, SubscriptionPatch } from '../domain';

export interface OrdersPort {
  /** Turns the cart into an order and empties it. Recurring lines become subscriptions. */
  placeOrder(input: PlaceOrderInput): Promise<Order>;
  getOrder(number: string): Promise<Order>;
  /** The recurring offer, or null when the backend has none. Read at build time (product page), so it must work without a browser. */
  getRecurringPolicy(): Promise<RecurringPolicy | null>;
  listOrders(filter?: { status?: OrderStatus }): Promise<Order[]>;
  listSubscriptions(): Promise<Subscription[]>;
  createSubscriptionFromOrder(orderId: string): Promise<Subscription>;
  updateSubscription(id: string, patch: SubscriptionPatch): Promise<Subscription>;
  skipNextDelivery(id: string): Promise<Subscription>;
  cancelSubscription(id: string): Promise<void>;
}
