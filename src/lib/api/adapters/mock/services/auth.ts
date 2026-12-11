/**
 * The mock's auth port: an email-code sign-in that accepts any 6-digit code and
 * keeps the session in mock state, so the account area works without a backend.
 */
import { ApiError } from '../../../domain';
import type { AuthPort } from '../../../ports/auth';
import { EMAIL, type MockContext } from '../context';
import { LATENCY, wait } from '../latency';
import { mutate, readState } from '../state/storage';

export const authService = ({ seed, sampleCustomer }: MockContext): AuthPort => ({
  async getSession() {
    const { customer } = readState();
    return customer ? { customer } : null;
  },
  async requestCode(email) {
    await wait(LATENCY.form);
    if (!EMAIL.test(email.trim())) throw ApiError.invalid([{ field: 'email', code: 'email', message: 'Enter a valid email address.' }]);
  },
  async verifyCode(_email, code) {
    await wait(LATENCY.auth);
    if (!/^\d{6}$/.test(code.trim())) throw ApiError.invalid([{ field: 'code', code: 'format', message: 'Enter the 6 digits from the email.' }]);
    return mutate((state) => {
      // Guest orders placed in this browser join the account, as a real sign-in would merge them.
      for (const order of state.orders) order.guest = false;
      seed(state);
      state.customer = sampleCustomer;
      return { customer: sampleCustomer };
    });
  },
  async signOut() {
    mutate((state) => {
      state.customer = null;
    });
  },
  // Other tabs reach the mock through the `storage` event, which boot.ts already listens to; there is nothing to subscribe to here.
  watch: () => () => {},
});
