/** Form submissions. */

export type ContactTopic = 'quote' | 'consultation' | 'order' | 'account' | 'other';

export interface ContactInput {
  name: string;
  business?: string;
  email: string;
  phone?: string;
  topic: ContactTopic;
  message: string;
}
