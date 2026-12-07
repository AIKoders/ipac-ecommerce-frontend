/**
 * The public environment, read once. Everything here is safe in the browser;
 * server-only values (KPulse's key) are read where they are used, from
 * `astro:env/server`. The schema that validates these at build time is in
 * astro.config.ts.
 *
 * Each key is read literally: Vite inlines only the `PUBLIC_*` names it sees, so
 * reading the whole object would ship every one of them to the browser. That
 * alone does not hide the Kart URL and key: they stay out of the bundle only
 * while nothing reachable reads them (the Kart adapter, behind its group
 * constant, and `composition/index.ts`, behind `anyKart`).
 */

export type AppEnv = 'production' | 'staging' | 'development';

// Getters, not values: a computed property is a top-level call the minifier
// cannot drop, which would keep this module (and the values it evaluates) in the
// client chunk through the Kart adapter's import even while every group is mock.
export const env = {
  get siteUrl() {
    return String(import.meta.env.PUBLIC_SITE_URL || 'http://localhost:4321').replace(/\/$/, '');
  },
  get appEnv() {
    return (['production', 'staging'].includes(String(import.meta.env.PUBLIC_APP_ENV)) ? import.meta.env.PUBLIC_APP_ENV : 'development') as AppEnv;
  },
  get indexable() {
    return String(import.meta.env.PUBLIC_INDEXABLE) === 'true';
  },
  get apiUrl() {
    return String(import.meta.env.PUBLIC_API_URL || '').replace(/\/$/, '');
  },
  get kartKey() {
    return String(import.meta.env.PUBLIC_KART_KEY || '');
  },
};
