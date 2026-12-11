/**
 * The mock's newsletter port: accepts a subscription and validates the address
 * the way a backend would. Like Kart, a sign-up grants email_marketing for that
 * address only when it never answered; a granted or withdrawn answer stands.
 */
import { ApiError } from '../../../domain';
import type { NewsletterPort } from '../../../ports/newsletter';
import { EMAIL } from '../context';
import { LATENCY, wait } from '../latency';
import { mutate } from '../state/storage';

export const newsletterService = (): NewsletterPort => ({
  async subscribe(email, policyVersion) {
    await wait(LATENCY.form);
    if (!EMAIL.test(email.trim())) throw ApiError.invalid([{ field: 'email', code: 'email', message: 'Enter a valid email address.' }]);
    mutate((state) => {
      if (!state.newsletter.includes(email.trim())) state.newsletter.push(email.trim());
      const answers = (state.consents[email.trim().toLowerCase()] ??= {});
      answers.email_marketing ??= { status: 'granted', policyVersion, recordedAt: new Date().toISOString() };
    });
  },
});
