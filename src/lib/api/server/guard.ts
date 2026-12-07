/**
 * The CSRF guard for the storefront's own JSON routes (`/api/auth/*`, later
 * `/api/cart/*`). Astro's built-in `checkOrigin` only looks at form content
 * types, so these routes need their own: POST only, an exact `Origin` (a
 * missing one is refused too), and a JSON body, which a cross-site form cannot
 * send. It never calls Kart; it only decides whether the request goes on.
 */

const GUARDED = /^\/api\/(auth|cart)\//;

export const isGuardedPath = (pathname: string): boolean => GUARDED.test(pathname);

function refusal(status: number, code: string, detail: string, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify({ status, code, detail }), {
    status,
    headers: { 'Content-Type': 'application/problem+json', 'Cache-Control': 'private, no-store', ...headers },
  });
}

/** Null when the request may proceed; otherwise the response that stops it. */
export function guard(request: Request, url: URL): Response | null {
  if (request.method !== 'POST') return refusal(405, 'method_not_allowed', 'This address only accepts POST.', { Allow: 'POST' });
  if (request.headers.get('Origin') !== url.origin) return refusal(403, 'origin_not_allowed', 'This request did not come from this site.');
  const type = request.headers.get('Content-Type')?.split(';')[0]?.trim().toLowerCase();
  if (type !== 'application/json') return refusal(415, 'unsupported_media_type', 'Send the body as application/json.');
  return null;
}
