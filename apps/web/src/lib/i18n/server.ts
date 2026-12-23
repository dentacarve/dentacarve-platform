import { cookies, headers } from 'next/headers';
import { cache } from 'react';
import {
  dirOf,
  LOCALE_COOKIE,
  LOCALE_HEADER,
  type Locale,
  resolveLocale,
  toLocale,
} from './config';
import { fmt, formatters } from './format';
import { MESSAGES } from './messages';

/**
 * The request's language (server components, layouts, generateMetadata).
 * Reading cookies/headers makes the route dynamic, which the language choice
 * needs anyway; data fetches keep their own revalidate caching.
 */
export const getLocale = cache(async (): Promise<Locale> => {
  const [h, jar] = await Promise.all([headers(), cookies()]);
  return resolveLocale({
    query: h.get(LOCALE_HEADER),
    cookie: jar.get(LOCALE_COOKIE)?.value,
    acceptLanguage: h.get('accept-language'),
  });
});

/** Everything a server component needs: locale, dictionary, direction, formatters, fmt. */
export const getI18n = cache(async () => {
  const locale = await getLocale();
  return { locale, dir: dirOf(locale), m: MESSAGES[locale], f: formatters(locale), fmt };
});

/**
 * Portal layouts: the account's saved language (User.locale) to adopt on this
 * device, or null when the visitor already chose one here (cookie or ?lang=).
 */
export async function savedLocaleToAdopt(saved: string | null | undefined): Promise<Locale | null> {
  const [h, jar] = await Promise.all([headers(), cookies()]);
  if (jar.get(LOCALE_COOKIE)?.value || h.get(LOCALE_HEADER)) return null;
  const l = toLocale(saved);
  return l && l !== (await getLocale()) ? l : null;
}
