/**
 * The mock's contact port: accepts the contact form and validates it
 * the way a backend would.
 */
import { ApiError } from '../../../domain';
import type { ContactPort } from '../../../ports/contact';
import { EMAIL } from '../context';
import { LATENCY, wait } from '../latency';

export const contactService = (): ContactPort => ({
  async submit(input) {
    await wait(LATENCY.form);
    const errors = [];
    if (!input.name.trim()) errors.push({ field: 'name', code: 'required', message: 'This field is required.' });
    if (!EMAIL.test(input.email.trim())) errors.push({ field: 'email', code: 'email', message: 'Enter a valid email address.' });
    if (!input.message.trim()) errors.push({ field: 'message', code: 'required', message: 'This field is required.' });
    if (errors.length) throw ApiError.invalid(errors);
  },
});
