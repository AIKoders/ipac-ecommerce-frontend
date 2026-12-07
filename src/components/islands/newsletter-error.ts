import { isApiError } from '@/lib/api';

/** Which footer or common message a failed sign-up shows. Branches on `code`, never on message text. */
export function newsletterErrorKey(cause: unknown): 'invalidEmail' | 'newsTooMany' | 'genericError' {
  if (!isApiError(cause)) return 'genericError';
  if (cause.code === 'invalid') return 'invalidEmail';
  if (cause.code === 'rate_limited') return 'newsTooMany';
  return 'genericError';
}
