export interface NewsletterPort {
  subscribe(email: string): Promise<void>;
}
