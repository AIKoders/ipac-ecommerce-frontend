/**
 * The contact form's port: how a message reaches the business.
 */
import type { ContactInput } from '../domain';

export interface ContactPort {
  submit(input: ContactInput): Promise<void>;
}
