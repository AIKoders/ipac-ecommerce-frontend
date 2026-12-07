/**
 * The account area's port: the overview, invoices and billing of the signed-in
 * shopper. Order history and subscriptions live in the orders port; reordering
 * is `cart.addLines`.
 */
import type { AccountOverview, BillingProfile, Invoice } from '../domain';

export interface AccountPort {
  getOverview(): Promise<AccountOverview>;
  listInvoices(): Promise<Invoice[]>;
  getBilling(): Promise<BillingProfile>;
}
