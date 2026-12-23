import { createApiClient } from '@dd/api-client';
import { API_URL } from '../config';

/** Server-side api-client (route handlers, server components). */
export function serverApi(
  opts: {
    token?: string | null;
    orgId?: string | null;
    ip?: string | null;
    /** Language for API display text (case types, tiers, plans, errors). */
    locale?: string | null;
  } = {},
) {
  return createApiClient({
    baseUrl: API_URL,
    getAccessToken: () => opts.token ?? null,
    getOrganizationId: () => opts.orgId ?? null,
    defaultHeaders: () => ({
      'x-client': 'web',
      ...(opts.ip ? { 'x-forwarded-for': opts.ip } : {}),
      ...(opts.locale ? { 'accept-language': opts.locale } : {}),
    }),
    timeoutMs: 15_000,
  });
}
