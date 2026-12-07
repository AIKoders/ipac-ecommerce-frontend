/**
 * The orders port: placing an order, reading it back, and the signed-in
 * shopper's order history and recurring schedules.
 */
import type { Order, OrderStatus, PlaceOrderInput, Subscription, SubscriptionPatch } from '../domain';

export interface OrdersPort {
  /** Turns the cart into an order and empties it. Recurring lines become subscriptions. */
  placeOrder(input: PlaceOrderInput): Promise<Order>;
  getOrder(number: string): Promise<Order>;
  listOrders(filter?: { status?: OrderStatus }): Promise<Order[]>;
  listSubscriptions(): Promise<Subscription[]>;
  createSubscriptionFromOrder(orderId: string): Promise<Subscription>;
  updateSubscription(id: string, patch: SubscriptionPatch): Promise<Subscription>;
  skipNextDelivery(id: string): Promise<Subscription>;
  cancelSubscription(id: string): Promise<void>;
}
