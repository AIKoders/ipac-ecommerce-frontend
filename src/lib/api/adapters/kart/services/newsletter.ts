/**
 * The Kart adapter's newsletter port: sends a subscription to Kart, which
 * answers 202 whatever the address.
 */
import type { NewsletterPort } from '../../../ports/newsletter';
import type { KartContext } from '../context';
import { toNewsletterBody } from '../mappers/newsletter';
import { ROUTES } from '../routes';
import type { KartNewsletterAccepted } from '../types/newsletter';

export const newsletterService = ({ kart }: Pick<KartContext, 'kart'>): NewsletterPort => ({
  async subscribe(email, policyVersion) {
    await kart.request<KartNewsletterAccepted>(ROUTES.newsletter, { method: 'POST', body: toNewsletterBody(email, policyVersion) });
  },
});
