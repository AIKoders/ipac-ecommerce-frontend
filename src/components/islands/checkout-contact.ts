import type { Customer } from '@/lib/api';

const filled = (value: string): string | undefined => value.trim() || undefined;

/**
 * Who the order is for. A signed-in shopper's email comes from the session (it
 * is what Kart knows them by, and the mock must not guess from its own stored
 * customer); a guest's is what they typed. Phone is collected from guests only.
 */
export function contactFor(customer: Customer | null, form: { email: string; phone: string }): { email: string | undefined; phone: string | undefined } {
  return customer ? { email: customer.email, phone: undefined } : { email: filled(form.email), phone: filled(form.phone) };
}
