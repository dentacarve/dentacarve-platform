'use client';
import { createApiClient, HttpClient, isSessionEnded } from '@dd/api-client';
import { BFF_BASE } from '../config';

/** Our own same-origin auth routes (refresh/logout/otp) — not the DentaCarve API. */
export const bffAuth = new HttpClient({ baseUrl: '' });

let signingOut = false;

/**
 * The one browser api-client. Calls go to /api/bff (cookie → bearer on the
 * server). On a 401 the client's built-in single-flight refresh hits
 * /api/auth/refresh once, then retries.
 */
export const api = createApiClient({
  baseUrl:
    typeof window === 'undefined'
      ? `http://localhost${BFF_BASE}`
      : `${window.location.origin}${BFF_BASE}`,
  refresh: async () => {
    try {
      await bffAuth.request('POST', '/api/auth/refresh', { anonymous: true });
      return true;
    } catch (e) {
      if (isSessionEnded(e)) return false;
      throw e; // offline or server restarting: stay signed in
    }
  },
  onUnauthorized: () => {
    if (signingOut || typeof window === 'undefined') return;
    signingOut = true;
    const next = window.location.pathname + window.location.search;
    // Full reload on purpose: drops all client caches after the session changes.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/login?next=${encodeURIComponent(next)}`);
  },
  defaultHeaders: { 'x-app-version': 'web' },
  timeoutMs: 30_000,
});

export type BrowserApi = typeof api;

/**
 * Signed URLs served by the local-storage driver live on the API origin, which
 * the browser may not be allowed to call (CORS). Route them through the BFF.
 * R2/S3 URLs (other hosts) are left alone.
 */
export function browserUrl(url: string): string {
  try {
    const u = new URL(url);
    if (u.pathname.startsWith('/v1/storage/local/')) return `${BFF_BASE}${u.pathname}${u.search}`;
    return url;
  } catch {
    return url;
  }
}
