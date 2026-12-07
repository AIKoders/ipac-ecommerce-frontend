/**
 * Kart's `GET /store/v1/channel` as it travels on the wire (snake_case),
 * written by hand and checked against `StoreChannelOut` in
 * `app/modules/tenancy/schemas.py`. The store's public info (phone, email,
 * address, social links) rides in `custom_fields` under the `store.` namespace.
 */
export interface KartChannel {
  object: 'channel';
  id: string;
  code: string;
  name: string;
  currency: string;
  default_locale: string;
  locales: string[];
  countries: string[];
  prices_include_tax: boolean;
  store_name: string;
  legal_name: string | null;
  /** Minor units of `currency`. Null today (Kart has no source for it yet); typed wider so a value does not need a type change. */
  free_delivery_threshold: number | null;
  custom_fields: Record<string, unknown>;
}
