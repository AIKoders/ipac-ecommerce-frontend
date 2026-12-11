/**
 * The Kart adapter's account port. Overview, invoices and billing have no Kart
 * route yet, so they answer honest empty values without a request; consents
 * are the one account call that reaches Kart.
 */
import type { AccountPort } from '../../../ports/account';
import { EMPTY_BILLING, EMPTY_INVOICES, EMPTY_OVERVIEW } from '../mappers/account';
import { toConsents, toConsentsChange } from '../mappers/consents';
import { ROUTES } from '../routes';
import type { KartContext } from '../context';
import type { KartConsents } from '../types/consents';

export const accountService = ({ kart }: Pick<KartContext, 'kart'>): AccountPort => ({
  getOverview: async () => structuredClone(EMPTY_OVERVIEW),
  listInvoices: async () => [...EMPTY_INVOICES],
  getBilling: async () => structuredClone(EMPTY_BILLING),
  getConsents: async () => toConsents(await kart.request<KartConsents>(ROUTES.meConsents)),
  updateConsents: async (changes) => toConsents(await kart.request<KartConsents>(ROUTES.meConsents, { method: 'PUT', body: toConsentsChange(changes) })),
});
