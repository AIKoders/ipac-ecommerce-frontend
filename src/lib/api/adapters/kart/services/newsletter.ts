/**
 * The Kart adapter's newsletter port: sends a subscription to Kart.
 */
import type { NewsletterPort } from '../../../ports/newsletter';
import { ROUTES } from '../routes';
import type { KartContext } from '../context';

export const newsletterService = ({ kart }: KartContext): NewsletterPort => ({
  subscribe: (email) => kart.request<void>(ROUTES.newsletter, { method: 'POST', body: { email } }),
});
