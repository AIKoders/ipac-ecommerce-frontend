/**
 * The server-only door: the session routes and the request guard that
 * `src/pages/api/**` and `src/middleware.ts` use. Nothing else may import it.
 */
export { authRoutes } from './composition/server';
export { guard, isGuardedPath } from './server/guard';

/** What an on-demand session route answers while its group is still on the mock. */
export const notFound = (): Response => new Response(null, { status: 404, headers: { 'Cache-Control': 'private, no-store' } });
