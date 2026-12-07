/** Kart's `/me/consents`, checked against `ConsentState` / `ConsentsChangeIn` in `app/modules/customers/schemas.py`. */
export type KartConsentPurpose = 'email_marketing' | 'sms_marketing' | 'whatsapp_marketing' | 'personalization' | 'review_requests';

export interface KartConsentState {
  purpose: KartConsentPurpose;
  status: 'granted' | 'withdrawn' | null;
  policy_version: string | null;
  recorded_at: string | null;
}

export interface KartConsents {
  object: 'consents';
  data: KartConsentState[];
}

/** One to five entries, each purpose once; extra fields are refused. */
export interface KartConsentsChange {
  consents: { purpose: KartConsentPurpose; status: 'granted' | 'withdrawn'; policy_version?: string }[];
}
