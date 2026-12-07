import type { ConsentPurpose } from '../../../domain';

/** Kart's purposes, in the order its `/me/consents` lists them. */
export const CONSENT_PURPOSES: readonly ConsentPurpose[] = ['email_marketing', 'sms_marketing', 'whatsapp_marketing', 'personalization', 'review_requests'];
