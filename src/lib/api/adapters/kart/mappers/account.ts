/**
 * What the account shows while Kart has no overview, invoices or billing
 * routes (they arrive with phase 5). They are empty on purpose: a shopper with
 * no history sees honest empty states, never invented numbers. The currency is
 * a constant because asking Kart for it would cost a request for a zero.
 */
import type { AccountOverview, BillingProfile, Invoice } from '../../../domain';

export const EMPTY_OVERVIEW: AccountOverview = {
  stats: { orderCount: 0, totalSpent: { amount: 0, currency: 'USD' }, activeSubscriptions: 0 },
  next: null,
  lastOrder: null,
  restock: [],
  buyAgain: [],
};

export const EMPTY_INVOICES: Invoice[] = [];

/** `terms: null` is how the UI knows to hide "Payment terms" instead of promising Net 30. */
export const EMPTY_BILLING: BillingProfile = { card: null, netTermsAvailable: false, terms: null, addresses: [] };
