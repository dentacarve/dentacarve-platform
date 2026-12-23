/** Server-side API origin (no /v1 — the api-client adds it). Never shipped to the browser. */
export const API_URL = (process.env.API_URL ?? 'http://localhost:4000').replace(/\/+$/, '');

const prod = process.env.NODE_ENV === 'production';

/**
 * Cookie names (security review S-1). In production the `__Host-` prefix pins
 * a cookie to this exact host, Path=/ and Secure (no Domain, so a sibling
 * subdomain can't plant or read it). The refresh cookie is scoped to the auth
 * routes (Path=/api/auth), which a `__Host-` cookie can't be, so it uses
 * `__Secure-`. Plain names locally because http://localhost isn't Secure in
 * every browser.
 */
export const COOKIE = {
  access: prod ? '__Host-df_at' : 'df_at',
  refresh: prod ? '__Secure-df_rt' : 'df_rft',
  org: prod ? '__Host-df_org' : 'df_org',
  /** Non-secret "a refreshable session exists" hint for the page proxy (it can't see the refresh cookie). */
  session: prod ? '__Host-df_s' : 'df_s',
} as const;

/** The refresh cookie is only ever sent to these routes. */
export const REFRESH_PATH = '/api/auth';

/** Pre-S-1 cookie names (Path=/), cleared on sign-in / sign-out. */
export const LEGACY_COOKIES = ['df_rt', ...(prod ? ['df_at', 'df_org'] : [])] as const;

/** Browser-side base for @dd/api-client: every call goes through the BFF proxy. */
export const BFF_BASE = '/api/bff';
