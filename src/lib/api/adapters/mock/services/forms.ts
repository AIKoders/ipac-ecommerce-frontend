import { ApiError } from '../../../domain';
import type { StorefrontApi } from '../../../contracts';
import { EMAIL } from '../context';
import { LATENCY, wait } from '../latency';
import { mutate } from '../state/storage';

export const formsService = (): StorefrontApi['forms'] => ({
  async submitContact(input) {
    await wait(LATENCY.form);
    const errors = [];
    if (!input.name.trim()) errors.push({ field: 'name', code: 'required', message: 'This field is required.' });
    if (!EMAIL.test(input.email.trim())) errors.push({ field: 'email', code: 'email', message: 'Enter a valid email address.' });
    if (!input.message.trim()) errors.push({ field: 'message', code: 'required', message: 'This field is required.' });
    if (errors.length) throw ApiError.invalid(errors);
  },
  async subscribeNewsletter(email) {
    await wait(LATENCY.form);
    if (!EMAIL.test(email.trim())) throw ApiError.invalid([{ field: 'email', code: 'email', message: 'Enter a valid email address.' }]);
    mutate((state) => {
      if (!state.newsletter.includes(email.trim())) state.newsletter.push(email.trim());
    });
  },
});
