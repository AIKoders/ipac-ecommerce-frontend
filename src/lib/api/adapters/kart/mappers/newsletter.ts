import type { KartNewsletterBody } from '../types/newsletter';

/** The policy version is the one the shopper saw; Kart records it with the consent it grants. */
export const toNewsletterBody = (email: string, policyVersion: string): KartNewsletterBody => ({ email, policy_version: policyVersion });
