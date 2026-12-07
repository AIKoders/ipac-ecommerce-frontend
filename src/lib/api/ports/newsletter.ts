/**
 * The newsletter port: how an email address is subscribed.
 */
export interface NewsletterPort {
  subscribe(email: string): Promise<void>;
}
