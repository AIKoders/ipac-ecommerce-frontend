import type { APIRoute } from 'astro';
import { apiPlan } from '@/lib/api';
import { authRoutes, notFound } from '@/lib/api/server';

export const prerender = false;

/**
 * Part of the shopper's session (see `adapters/kart/server/auth-routes`). It
 * answers 404 until the account area is switched to Kart, so a build on the
 * mock exposes nothing; the CSRF guard in the middleware runs before this.
 */
export const POST: APIRoute = (context) => (apiPlan.account === 'kart' ? authRoutes.signOut(context) : notFound());
