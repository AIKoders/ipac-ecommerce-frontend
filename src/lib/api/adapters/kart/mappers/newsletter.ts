import type { KartNewsletterBody } from '../types/newsletter';

/** The consent version is not collected yet, so the body is the address alone. */
export const toNewsletterBody = (email: string): KartNewsletterBody => ({ email });
