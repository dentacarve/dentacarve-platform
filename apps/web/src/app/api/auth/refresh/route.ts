import { rejectCrossSite } from '@/lib/server/csrf';
import { NextResponse, type NextRequest } from 'next/server';
import { COOKIE } from '@/lib/config';
import { LOCALE_COOKIE, resolveLocale } from '@/lib/i18n/config';
import { safeNext } from '@/lib/roles';
import { clearAuthCookies, clientIp, refreshTokens, writeTokenCookies } from '@/lib/server/tokens';

/** Called by the browser api-client on 401. Reads the httpOnly refresh cookie; returns no tokens. */
export async function POST(req: NextRequest) {
  const forbidden = rejectCrossSite(req);
  if (forbidden) return forbidden;
  const rt = req.cookies.get(COOKIE.refresh)?.value;
  let pair: Awaited<ReturnType<typeof refreshTokens>> = null;
  try {
    pair = rt ? await refreshTokens(rt, clientIp(req.headers)) : null;
  } catch {
    // The API is down or restarting. The session may be fine: keep the cookies.
    return NextResponse.json(
      { error: { code: 'API_UNREACHABLE', message: 'The DentaCarve API is not reachable' } },
      { status: 503 },
    );
  }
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

const TRY_AGAIN = {
  en: 'We can’t reach DentaCarve right now. Trying again…',
  ar: 'يتعذر الوصول إلى DentaCarve الآن. جارٍ إعادة المحاولة…',
  fr: 'DentaCarve est momentanément inaccessible. Nouvelle tentative…',
  ru: 'Сейчас нет связи с DentaCarve. Повторяем попытку…',
};

/** The API did not answer: reload this address in a few seconds, still signed in. */
function tryAgainPage(req: NextRequest) {
  const locale = resolveLocale({
    cookie: req.cookies.get(LOCALE_COOKIE)?.value,
    acceptLanguage: req.headers.get('accept-language'),
  });
  return new NextResponse(
    `<!doctype html><html lang="${locale}" dir="${locale === 'ar' ? 'rtl' : 'ltr'}"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="refresh" content="5"><title>DentaCarve</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0A3D32;color:#F1F7F2;font:16px Inter,system-ui,sans-serif"><p style="padding:24px;text-align:center">${TRY_AGAIN[locale]}</p></body></html>`,
    {
      status: 503,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
        'retry-after': '5',
      },
    },
  );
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
  let pair: Awaited<ReturnType<typeof refreshTokens>>;
  try {
    pair = await refreshTokens(rt, clientIp(req.headers));
  } catch {
    return tryAgainPage(req);
  }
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
