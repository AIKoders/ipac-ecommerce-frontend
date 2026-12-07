/**
 * Kart's sign-in answers into the domain's `Customer` and the pieces the BFF
 * routes hand out. The refresh token stays in `KartTokens` for the server;
 * only the browser-safe part ever leaves it.
 */
import type { Customer } from '../../../domain';
import type { KartMe, KartSignedIn, KartTokenPair } from '../types/auth';

/** `company` is the company's name, or null when Kart holds none for the customer. */
export function toCustomer(me: KartMe): Customer {
  return { id: me.id, firstName: me.first_name ?? '', company: me.company?.name ?? null, email: me.email ?? '' };
}

export interface KartTokens {
  accessToken: string;
  expiresIn: number;
  refreshToken: string;
  refreshExpiresAt: string;
}

export function toTokenPair(pair: KartTokenPair): KartTokens {
  return { accessToken: pair.access_token, expiresIn: pair.expires_in, refreshToken: pair.refresh_token, refreshExpiresAt: pair.refresh_expires_at };
}

export function toSignedIn(signedIn: KartSignedIn): KartTokens & { customer: Customer } {
  return { ...toTokenPair(signedIn), customer: toCustomer(signedIn.customer) };
}
