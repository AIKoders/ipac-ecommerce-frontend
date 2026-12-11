/**
 * Version of the consent copy the shopper sees next to a marketing toggle or
 * the newsletter field. It is sent with every consent write so the backend can
 * prove what was agreed to. It must track the privacy page once that page
 * exists (change both together); until then it is the date of the consent copy.
 * The Kart contract recorder pins the same value (RECORD_POLICY_VERSION), so a
 * change here needs a re-record.
 */
export const POLICY_VERSION = '2026-12-07';
