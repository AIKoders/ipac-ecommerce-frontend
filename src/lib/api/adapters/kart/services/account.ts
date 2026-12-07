/**
 * The Kart adapter's account port: the shopper's overview, invoices and
 * billing over Kart's store routes, mapped into the domain model.
 */
import type { AccountPort } from '../../../ports/account';
import type { AccountOverview, BillingProfile, Invoice } from '../../../domain';
import { adapt } from '../mappers/legacy';
import { ROUTES } from '../routes';
import type { KartContext } from '../context';
import type { KartList } from '../transport/client';

export const accountService = ({ kart }: KartContext): AccountPort => ({
  getOverview: async () => adapt.resource<AccountOverview>(await kart.request(ROUTES.overview)),
  listInvoices: async () => adapt.page<Invoice>(await kart.request<KartList<unknown>>(ROUTES.invoices)).items,
  getBilling: async () => adapt.resource<BillingProfile>(await kart.request(ROUTES.billing)),
});
