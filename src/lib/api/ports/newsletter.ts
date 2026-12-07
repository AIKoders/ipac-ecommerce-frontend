/**
 * The newsletter port: how an email address is subscribed. The policy version
 * is the one the shopper saw, so the backend can record what they agreed to.
 */
export interface NewsletterPort {
  subscribe(email: string, policyVersion: string): Promise<void>;
}
