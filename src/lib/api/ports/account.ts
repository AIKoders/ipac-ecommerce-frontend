/**
 * The account area's port: what the signed-in shopper can read and change.
 */
import type { AccountOverview, BillingProfile, Cart, Invoice, Order, OrderStatus, Subscription, SubscriptionPatch } from '../domain';

export interface AccountPort {
  getOverview(): Promise<AccountOverview>;
  listOrders(filter?: { status?: OrderStatus }): Promise<Order[]>;
  /** Puts every line of a past order back in the cart, as one-time purchases. */
  reorder(orderId: string): Promise<Cart>;
  listSubscriptions(): Promise<Subscription[]>;
  createSubscriptionFromOrder(orderId: string): Promise<Subscription>;
  updateSubscription(id: string, patch: SubscriptionPatch): Promise<Subscription>;
  skipNextDelivery(id: string): Promise<Subscription>;
  cancelSubscription(id: string): Promise<void>;
  listInvoices(): Promise<Invoice[]>;
  getBilling(): Promise<BillingProfile>;
}
