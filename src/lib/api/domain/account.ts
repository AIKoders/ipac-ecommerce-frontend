import type { Money } from './common';
import type { ProductSummary } from './catalog';
import type { Order, OrderLine } from './orders';
import type { Address } from './store';

/** Everything behind the signed-in shopper: subscriptions, invoices, restock, billing. */

export type SubscriptionStatus = 'active' | 'paused';

export interface Subscription {
  id: string;
  number: string;
  status: SubscriptionStatus;
  intervalWeeks: number;
  /** Null while paused. */
  nextDeliveryAt: string | null;
  lines: OrderLine[];
  perDelivery: Money;
}

export interface SubscriptionPatch {
  intervalWeeks?: number;
  status?: SubscriptionStatus;
}

export type InvoiceStatus = 'paid' | 'due_on_delivery';

export interface Invoice {
  id: string;
  number: string;
  orderNumber: string;
  issuedAt: string;
  total: Money;
  status: InvoiceStatus;
}


export interface RestockSuggestion {
  product: ProductSummary;
  daysLeft: number;
  /** 0 to 100, of the estimated supply. */
  percentLeft: number;
  due: boolean;
  lastOrderedAt: string;
}

export type NextDelivery = { kind: 'order'; order: Order } | { kind: 'subscription'; subscription: Subscription };

export interface AccountOverview {
  stats: {
    orderCount: number;
    totalSpent: Money;
    activeSubscriptions: number;
  };
  next: NextDelivery | null;
  lastOrder: Order | null;
  restock: RestockSuggestion[];
  buyAgain: ProductSummary[];
}

export interface SavedAddress {
  id: string;
  label: string;
  isDefault: boolean;
  address: Address | null;
  note: string | null;
}

export interface BillingProfile {
  card: { brand: string; last4: string; expMonth: number; expYear: number } | null;
  netTermsAvailable: boolean;
  addresses: SavedAddress[];
}
