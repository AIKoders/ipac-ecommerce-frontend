/**
 * The account area's port: the overview, invoices and billing of the signed-in
 * shopper, plus their consents. Order history and subscriptions live in the orders port; reordering
 * is `cart.addLines`.
 */
import type { AccountOverview, BillingProfile, Consent, ConsentChange, Invoice } from '../domain';

export interface AccountPort {
  getOverview(): Promise<AccountOverview>;
  listInvoices(): Promise<Invoice[]>;
  getBilling(): Promise<BillingProfile>;
  /** Every consent purpose, in the backend's order. Rejects with code `feature_disabled` when the store does not collect consent. */
  getConsents(): Promise<Consent[]>;
  /** Records the changes and answers with every purpose as stored. */
  updateConsents(changes: ConsentChange[]): Promise<Consent[]>;
}
