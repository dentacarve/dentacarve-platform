import { isSessionEnded } from '@dd/api-client';
import type { TokenPair } from '@dd/shared';
import { COOKIE, LEGACY_COOKIES, REFRESH_PATH } from '../config';
import { serverApi } from './api';

type CookieWriter = {
  set: (name: string, value: string, opts: Record<string, unknown>) => unknown;
};

const secure = process.env.NODE_ENV === 'production';

export function writeTokenCookies(jar: CookieWriter, pair: TokenPair) {
  jar.set(COOKIE.access, pair.accessToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    expires: new Date(pair.accessTokenExpiresAt),
  });
  // Refresh token: only the auth routes ever receive it, never cross-site.
  jar.set(COOKIE.refresh, pair.refreshToken, {
    httpOnly: true,
    sameSite: 'strict',
    secure,
    path: REFRESH_PATH,
    expires: new Date(pair.refreshTokenExpiresAt),
  });
  jar.set(COOKIE.session, '1', {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    expires: new Date(pair.refreshTokenExpiresAt),
  });
  for (const name of LEGACY_COOKIES)
    if (!(Object.values(COOKIE) as string[]).includes(name))
      jar.set(name, '', { path: '/', maxAge: 0 });
}

export function writeOrgCookie(jar: CookieWriter, orgId: string) {
  jar.set(COOKIE.org, orgId, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: 60 * 60 * 24 * 90,
  });
}

export function clearAuthCookies(jar: CookieWriter) {
  for (const name of [COOKIE.access, COOKIE.org, COOKIE.session])
    jar.set(name, '', { httpOnly: true, sameSite: 'lax', secure, path: '/', maxAge: 0 });
  jar.set(COOKIE.refresh, '', {
    httpOnly: true,
    sameSite: 'strict',
    secure,
    path: REFRESH_PATH,
    maxAge: 0,
  });
  for (const name of LEGACY_COOKIES)
    if (!(Object.values(COOKIE) as string[]).includes(name))
      jar.set(name, '', { path: '/', maxAge: 0 });
}

/**
 * Refresh tokens rotate and a REUSED refresh token revokes the whole session
 * family (API rule). Parallel requests (several tabs, a page load plus client
 * fetches) must therefore never present the same refresh token twice: calls are
 * single-flighted per token and the result is remembered briefly so stragglers
 * holding the old cookie get the new pair instead of tripping reuse detection.
 * (Other web servers do not share this memory: the API allows a short repeat for them.)
 *
 * `null` = the session has ended. Throws when the API could not be asked, so the
 * caller keeps the cookies.
 */
const inflight = new Map<string, Promise<TokenPair | null>>();
const recent = new Map<string, { pair: TokenPair; at: number }>();
const GRACE_MS = 60_000;

export function refreshTokens(refreshToken: string, ip?: string | null): Promise<TokenPair | null> {
  const now = Date.now();
  for (const [k, v] of recent) if (now - v.at > GRACE_MS) recent.delete(k);
  const hit = recent.get(refreshToken);
  if (hit) return Promise.resolve(hit.pair);
  let p = inflight.get(refreshToken);
  if (!p) {
    p = serverApi({ ip })
      .auth.refresh({ refreshToken })
      .then((pair) => {
        recent.set(refreshToken, { pair, at: Date.now() });
        return pair;
      })
      .catch((e: unknown) => {
        if (isSessionEnded(e)) return null;
        throw e;
      })
      .finally(() => inflight.delete(refreshToken));
    inflight.set(refreshToken, p);
  }
  return p;
}

export function clientIp(headers: Headers): string | null {
  return headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? headers.get('x-real-ip');
}
