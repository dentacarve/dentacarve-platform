import { type NextRequest, NextResponse } from 'next/server';
import { COOKIE } from './lib/config';
import {
  LOCALE_COOKIE,
  LOCALE_COOKIE_MAX_AGE,
  LOCALE_HEADER,
  LOCALE_QUERY,
  toLocale,
} from './lib/i18n/config';
import { isPrivatePath } from './lib/seo/public-paths';

/**
 * `?lang=xx` (hreflang alternates, shared links): pass it to the server render
 * as a request header and remember it in the language cookie.
 */
function next(req: NextRequest): NextResponse {
  const lang = toLocale(req.nextUrl.searchParams.get(LOCALE_QUERY));
  if (!lang) return NextResponse.next();
  const headers = new Headers(req.headers);
  headers.set(LOCALE_HEADER, lang);
  const res = NextResponse.next({ request: { headers } });
  if (req.cookies.get(LOCALE_COOKIE)?.value !== lang)
    res.cookies.set(LOCALE_COOKIE, lang, {
      path: '/',
      maxAge: LOCALE_COOKIE_MAX_AGE,
      sameSite: 'lax',
      secure: req.nextUrl.protocol === 'https:',
    });
  return res;
}

/**
 * Page gate (the earlier app `middleware.ts` pattern: cheap cookie check here, real checks in
 * the layouts). When the 15-minute access cookie has expired but a refreshable
 * session exists, bounce through GET /api/auth/refresh (the only place the
 * refresh cookie is sent — Path=/api/auth, SameSite=Strict) and come back, so
 * server components render with a valid token.
 */
export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const isLogin = pathname === '/login';
  // Only the signed-in areas need a session; marketing pages, guides, metadata routes and unknown URLs (404) don't.
  const isPublic = !isLogin && !isPrivatePath(pathname);
  const at = req.cookies.get(COOKIE.access)?.value;
  const hasSession = !!req.cookies.get(COOKIE.session)?.value;

  // /delete-account is public but shows the signed-in deletion form, so it refreshes an expired access cookie too.
  const wantsSession = pathname === '/delete-account' && hasSession;
  if (at || (isPublic && !wantsSession)) return next(req);
  if (hasSession) {
    const url = req.nextUrl.clone();
    url.pathname = '/api/auth/refresh';
    url.search = `?next=${encodeURIComponent(isLogin ? '/app' : pathname + search)}`;
    return NextResponse.redirect(url);
  }
  if (isLogin) return next(req);
  const url = req.nextUrl.clone();
  url.pathname = '/login';
  url.search = `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    '/((?!api/|_next/|favicon|icon|robots|.*\\.(?:png|svg|jpg|ico|webp|stl|glb|mp4|pdf)$).*)',
  ],
};
