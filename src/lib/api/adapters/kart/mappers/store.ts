/**
 * The channel's public info into `StoreSettings`. Kart has no source yet for
 * the free-delivery threshold, the recurring policy or the service area, so
 * they map to neutral values until Kart exposes them; the store group is not
 * ready to switch to Kart before they do.
 */
import type { Address, StoreSettings } from '../../../domain';
import type { KartChannel } from '../types/store';

const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value : null);

function toAddress(value: unknown): Address | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const line1 = text(raw.line1);
  const city = text(raw.city);
  if (!line1 || !city) return null;
  return {
    line1,
    ...(text(raw.line2) ? { line2: text(raw.line2) as string } : {}),
    city,
    region: text(raw.region) ?? '',
    postalCode: text(raw.postal_code) ?? '',
    country: text(raw.country) ?? '',
  };
}

export function toSettings(channel: KartChannel): StoreSettings {
  const fields = channel.custom_fields;
  return {
    name: channel.store_name,
    legalName: channel.legal_name ?? channel.store_name,
    currency: channel.currency,
    serviceArea: text(fields['store.service_area']) ?? '',
    freeDeliveryThreshold: { amount: 0, currency: channel.currency },
    recurring: { discountPercent: 0, intervalWeeks: [], defaultIntervalWeeks: 0 },
    contact: { phone: text(fields['store.phone']), email: text(fields['store.email']), address: toAddress(fields['store.address']) },
    social: { facebook: text(fields['store.social_facebook']), instagram: text(fields['store.social_instagram']) },
  };
}
