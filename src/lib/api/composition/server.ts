import { env } from '@/config/env';
import { createAuthRoutes } from '../adapters/kart/server/auth-routes';

/**
 * The server-side half of composition: wires the Kart session routes to the
 * deployment's API address and key. Composition is the only place that knows
 * adapters, so the server door re-exports from here.
 */
export const authRoutes = createAuthRoutes({ baseUrl: env.apiUrl, key: env.kartKey });
