/**
 * Kart's shopper sign-in on the wire, written by hand and checked against
 * `Me`, `TokenPair` and `SignedInOut` in `app/modules/customers/api/store.py`.
 */
export interface KartMeCompany {
  id: string;
  name: string;
}

export interface KartMe {
  id: string;
  email: string | null;
  first_name: string | null;
  last_name: string | null;
  locale: string | null;
  signed_up_at: string | null;
  /** Absent on fixtures recorded before KART-340 PR1; null when the customer has none. */
  company?: KartMeCompany | null;
}

export interface KartTokenPair {
  access_token: string;
  token_type: string;
  /** Seconds. */
  expires_in: number;
  refresh_token: string;
  refresh_expires_at: string;
}

/** Verify and, since KART-340 PR1, refresh answer with this shape. */
export interface KartSignedIn extends KartTokenPair {
  customer: KartMe;
}

export interface KartEmailCodeBody {
  email: string;
  locale?: string;
}

export interface KartVerifyBody {
  email: string;
  code: string;
}

export interface KartRefreshBody {
  refresh_token: string;
}
