/** Kart's `POST /store/v1/newsletter`, checked against `NewsletterIn` / `NewsletterOut` in `app/modules/customers/schemas.py`. */
export interface KartNewsletterBody {
  email: string;
  policy_version?: string;
}

/** Always `accepted`, whatever the address: the answer never says whether it was known. */
export interface KartNewsletterAccepted {
  status: 'accepted';
}
