import { KART_SERVER_KEY } from 'astro:env/server';
import { env } from '@/config/env';
import { createAuthRoutes } from '../adapters/kart/server/auth-routes';

/**
 * The server-side half of composition: wires the Kart session routes to the
 * deployment's API address and keys. Composition is the only place that knows
 * adapters, so the server door re-exports from here.
 *
 * The store server key (KART_SERVER_KEY, KART-340 G1) is read only here, from
 * `astro:env/server`, so it can never reach the client bundle; the browser
 * keeps the publishable key. Dev and staging may run without it.
 */
export const authRoutes = createAuthRoutes({
  baseUrl: env.apiUrl,
  key: env.kartKey,
  serverKey: KART_SERVER_KEY,
  production: env.appEnv === 'production' || process.env.VERCEL_ENV === 'production',
});
