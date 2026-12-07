import type { APIRoute } from 'astro';
import { env } from '@/config/env';
import { site } from '@/config/site';
import { apiPlan, planStatus, type Backend } from '@/lib/api';
import { KPULSE_ENVIRONMENT } from '@/lib/kpulse/gate';

export const prerender = false;

/**
 * For KPulse's monitor: the storefront's functions answer, and, for every group
 * that talks to Kart, whether Kart does. The pages themselves are static, so a
 * backend outage degrades the store (no cart, no checkout) rather than taking
 * it down: "degraded" still answers 200. The body carries the plan (which
 * group is mock or kart) and never the backend's address.
 */
async function backend(): Promise<{ mode: Backend; plan: typeof apiPlan; ok: boolean; ms?: number }> {
  const { mode, configured } = planStatus(apiPlan, env.apiUrl);
  if (mode === 'mock') return { mode, plan: apiPlan, ok: true };
  if (!configured) return { mode, plan: apiPlan, ok: false };
  const started = performance.now();
  try {
    const response = await fetch(`${new URL(env.apiUrl).origin}/health`, { signal: AbortSignal.timeout(2500) });
    return { mode, plan: apiPlan, ok: response.ok, ms: Math.round(performance.now() - started) };
  } catch {
    return { mode, plan: apiPlan, ok: false, ms: Math.round(performance.now() - started) };
  }
}

export const GET: APIRoute = async () => {
  const api = await backend();
  const body = {
    status: api.ok ? 'ok' : 'degraded',
    service: site.kpulse.service,
    environment: KPULSE_ENVIRONMENT,
    release: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
    checks: { api },
  };
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
};
