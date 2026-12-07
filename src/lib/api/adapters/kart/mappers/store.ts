/**
 * The channel's public info into `StoreSettings`. Anything the business has
 * not filled in stays null: there are no neutral stand-ins, so a page can tell
 * "not set" from a value.
 */
import type { StoreSettings } from '../../../domain';
import type { KartChannel } from '../types/store';

const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value : null);

export function toSettings(channel: KartChannel): StoreSettings {
  const fields = channel.custom_fields;
  return {
    name: channel.store_name,
    legalName: channel.legal_name ?? channel.store_name,
    currency: channel.currency,
    contact: { phone: text(fields['store.phone']), email: text(fields['store.email']), address: text(fields['store.address']) },
    social: { facebook: text(fields['store.social_facebook']), instagram: text(fields['store.social_instagram']) },
  };
}
