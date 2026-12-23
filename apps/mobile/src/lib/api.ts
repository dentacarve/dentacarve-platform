import { Platform } from 'react-native';
import { type ApiClient, createApiClient, isSessionEnded } from '@dd/api-client';
import { devSettings } from './devSettings';
import { tokenStorage, userCache } from './storage';
import { mockFetch } from './mock/mockServer';
import { appVersionHeader } from './appInfo';
// core (not ../i18n): pure TS, no React Native imports -> no require cycle.
import { getLocale } from '../i18n/core';

/**
 * The ONE API client (rule: never raw fetch for API calls). Mock mode swaps
 * the client's `fetch` for the in-memory backend, so screens, hooks, refresh
 * and error handling run exactly the same code path in both modes.
 *
 * Global 401 handling follows the earlier app src/lib/api.ts: AuthProvider
 * registers a handler; @dd/api-client calls it after a failed refresh.
 */
let onUnauthorized: (() => void) | null = null;
let activeOrgId: string | null = null;
/** AuthProvider keeps this in sync with /v1/me. */
export function setActiveOrgId(id: string | null) {
  activeOrgId = id;
}
export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorized = fn;
}

/**
 * Connectivity inferred from request outcomes (the earlier app src/lib/api.ts) — no
 * netinfo native module, so the signal ships over OTA.
 */
let online = true;
const connectivityListeners = new Set<(v: boolean) => void>();
function setOnline(next: boolean) {
  if (online === next) return;
  online = next;
  connectivityListeners.forEach((fn) => fn(next));
}
export function subscribeConnectivity(fn: (v: boolean) => void): () => void {
  connectivityListeners.add(fn);
  return () => {
    connectivityListeners.delete(fn);
  };
}

const trackingFetch: typeof fetch = async (input, init) => {
  if (devSettings.isMock()) return mockFetch(input, init);
  try {
    const res = await fetch(input, init);
    setOnline(true);
    return res;
  } catch (e) {
    if (!(e instanceof Error && e.name === 'AbortError')) setOnline(false);
    throw e;
  }
};

async function refreshSession(): Promise<boolean> {
  const current = await tokenStorage.read();
  if (!current?.refreshToken) return false;
  try {
    const pair = await client.auth.refresh({ refreshToken: current.refreshToken });
    await tokenStorage.save(pair);
    return true;
  } catch (e) {
    if (isSessionEnded(e)) return false;
    throw e; // offline or server restarting: stay signed in
  }
}

function build(): ApiClient {
  return createApiClient({
    baseUrl: devSettings.apiBaseUrl(),
    getAccessToken: async () => (await tokenStorage.read())?.accessToken,
    // Active organisation → x-org-id (first membership; org switcher is Phase 2).
    getOrganizationId: () =>
      activeOrgId ?? userCache.read()?.memberships[0]?.organizationId ?? null,
    refresh: refreshSession,
    onUnauthorized: () => onUnauthorized?.(),
    fetch: trackingFetch,
    defaultHeaders: () => ({
      'x-platform': Platform.OS,
      'x-app-version': appVersionHeader(),
      // The app language on every call: the API localises catalogue text,
      // errors and guest responses with it (signed-in users' saved locale wins).
      'accept-language': getLocale(),
    }),
    timeoutMs: 30_000,
    // Zod validation of responses is opt-in; mismatches during the API build-out
    // would otherwise break demos. Flip on to catch contract drift.
    validateResponses: false,
  });
}

let client: ApiClient = build();
devSettings.subscribe(() => {
  client = build();
});

/** Current API client (rebuilt when the dev base URL changes). */
export function api(): ApiClient {
  return client;
}

export { ApiError, NetworkError, isApiError } from '@dd/api-client';

/**
 * Local-dev only: the API signs storage URLs with its own origin
 * (http://localhost:4000/…), which the Android emulator can't reach. Point
 * such URLs at the configured API host (10.0.2.2). No-op for real hosts.
 */
export function reachableUrl(url: string): string {
  const m = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/.*)?$/.exec(url);
  if (!m) return url;
  const base = devSettings.apiBaseUrl();
  if (/^https?:\/\/(localhost|127\.0\.0\.1)/.test(base)) return url;
  const origin = /^https?:\/\/[^/]+/.exec(base)?.[0];
  return origin ? origin + (m[3] ?? '') : url;
}
