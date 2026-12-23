import type { NextRequest } from 'next/server';
import { LOCALE_COOKIE, type Locale, resolveLocale } from './config';

/** Language of a route-handler request: the site's language cookie, else the browser's. */
export function requestLocale(req: NextRequest | Request): Locale {
  const cookie =
    'cookies' in req
      ? req.cookies.get(LOCALE_COOKIE)?.value
      : /(?:^|;\s*)dc_locale=([^;]+)/.exec(req.headers.get('cookie') ?? '')?.[1];
  return resolveLocale({ cookie, acceptLanguage: req.headers.get('accept-language') });
}
