import { rejectCrossSite } from '@/lib/server/csrf';
import { NextResponse, type NextRequest } from 'next/server';
import { COOKIE } from '@/lib/config';
import { safeNext } from '@/lib/roles';
import { clearAuthCookies, clientIp, refreshTokens, writeTokenCookies } from '@/lib/server/tokens';

/** Called by the browser api-client on 401. Reads the httpOnly refresh cookie; returns no tokens. */
export async function POST(req: NextRequest) {
  const forbidden = rejectCrossSite(req);
  if (forbidden) return forbidden;
  const rt = req.cookies.get(COOKIE.refresh)?.value;
  const pair = rt ? await refreshTokens(rt, clientIp(req.headers)) : null;
  if (!pair) {
    const res = NextResponse.json(
      { error: { code: 'UNAUTHENTICATED', message: 'Session ended, sign in again' } },
      { status: 401 },
    );
    clearAuthCookies(res.cookies);
    return res;
  }
  const res = NextResponse.json({ ok: true, accessTokenExpiresAt: pair.accessTokenExpiresAt });
  writeTokenCookies(res.cookies, pair);
  return res;
}

/**
 * Page-load refresh (the proxy can't see the refresh cookie: it is scoped to
 * /api/auth). The proxy bounces a page request with an expired access cookie
 * here; we rotate the pair, set the cookies and send the browser back.
 *
 * SameSite=Strict: after arriving from another site (email link, search) the
 * browser withholds the refresh cookie on this first hop, so we answer with a
 * same-origin meta refresh once (`hop=1`) — that navigation is same-site and
 * carries the cookie.
 */
export async function GET(req: NextRequest) {
  const next = safeNext(req.nextUrl.searchParams.get('next')) ?? '/app';
  const hop = req.nextUrl.searchParams.get('hop') === '1';
  const toLogin = () => {
    const url = req.nextUrl.clone();
    url.pathname = '/login';
    url.search = `?next=${encodeURIComponent(next)}`;
    const res = NextResponse.redirect(url, 303);
    clearAuthCookies(res.cookies);
    return res;
  };
  const rt = req.cookies.get(COOKIE.refresh)?.value;
  if (!rt) {
    if (hop) return toLogin();
    const again = `/api/auth/refresh?next=${encodeURIComponent(next)}&hop=1`;
    return new NextResponse(
      `<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${again.replace(/&/g, '&amp;')}"><title>Signing you in…</title>`,
      {
        status: 200,
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'no-store',
          'referrer-policy': 'same-origin',
        },
      },
    );
  }
  const pair = await refreshTokens(rt, clientIp(req.headers));
  if (!pair) return toLogin();
  const url = req.nextUrl.clone();
  const [pathname, search = ''] = next.split('?');
  url.pathname = pathname!;
  url.search = search ? `?${search}` : '';
  const res = NextResponse.redirect(url, 303);
  res.headers.set('cache-control', 'no-store');
  writeTokenCookies(res.cookies, pair);
  return res;
}
