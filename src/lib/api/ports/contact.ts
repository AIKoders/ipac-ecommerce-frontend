import type { ContactInput } from '../domain';

export interface ContactPort {
  submit(input: ContactInput): Promise<void>;
}
