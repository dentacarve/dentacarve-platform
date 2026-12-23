/**
 * Web languages (founder brief, Dec 2026): English (default), Arabic (RTL),
 * French and Russian. No /[locale] route segment: the language comes from
 *   1. `?lang=xx` on the URL (shareable, and what hreflang alternates point at),
 *   2. the `dc_locale` cookie (set by the language switcher),
 *   3. the browser's Accept-Language,
 *   4. English.
 * Signed-in users also have it saved on User.locale (PATCH /v1/me), which the
 * portal layouts copy into the cookie on a new device.
 *
 * Pure module (no next/* imports) so the proxy, server, client and tests share it.
 */
export const LOCALES = ['en', 'ar', 'fr', 'ru'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';

export const LOCALE_COOKIE = 'dc_locale';
/** Request header the proxy sets when the URL carries `?lang=`. */
export const LOCALE_HEADER = 'x-dc-locale';
export const LOCALE_QUERY = 'lang';
/** One year. */
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** Native names for the switcher (always shown in their own language). */
export const LOCALE_NAMES: Record<Locale, string> = {
  en: 'English',
  ar: 'العربية',
  fr: 'Français',
  ru: 'Русский',
};

/** Open Graph locale per language (en stays en_IN: primary market). */
export const OG_LOCALE: Record<Locale, string> = {
  en: 'en_IN',
  ar: 'ar_AE',
  fr: 'fr_FR',
  ru: 'ru_RU',
};

export const isLocale = (v: unknown): v is Locale =>
  typeof v === 'string' && (LOCALES as readonly string[]).includes(v);

export const isRtl = (l: Locale) => l === 'ar';
export const dirOf = (l: Locale): 'rtl' | 'ltr' => (isRtl(l) ? 'rtl' : 'ltr');

/** Normalise "fr-CA", "RU", "ar_SA" to a supported locale, or null. */
export function toLocale(tag: string | null | undefined): Locale | null {
  if (!tag) return null;
  const base = tag.trim().toLowerCase().split(/[-_]/)[0];
  return isLocale(base) ? base : null;
}

/** Best supported language from an Accept-Language header (q-values honoured). */
export function negotiateLocale(header: string | null | undefined): Locale | null {
  if (!header) return null;
  const ranked = header
    .split(',')
    .map((part, i) => {
      const [tag, ...params] = part.trim().split(';');
      const q = params
        .map((p) => p.trim())
        .find((p) => p.startsWith('q='))
        ?.slice(2);
      const weight = q === undefined ? 1 : Number(q);
      return { tag: tag ?? '', q: Number.isFinite(weight) ? weight : 0, i };
    })
    .filter((x) => x.tag && x.q > 0)
    .sort((a, b) => b.q - a.q || a.i - b.i);
  for (const r of ranked) {
    const l = toLocale(r.tag);
    if (l) return l;
  }
  return null;
}

/** The precedence described at the top of this file. */
export function resolveLocale(input: {
  query?: string | null;
  cookie?: string | null;
  acceptLanguage?: string | null;
}): Locale {
  return (
    toLocale(input.query) ??
    toLocale(input.cookie) ??
    negotiateLocale(input.acceptLanguage) ??
    DEFAULT_LOCALE
  );
}

/**
 * BCP-47 tag for Intl formatting. Arabic keeps Latin digits (prices, tooth
 * numbers and case references stay readable and match invoices).
 */
export function intlLocale(l: Locale): string {
  switch (l) {
    case 'ar':
      return 'ar-u-nu-latn';
    case 'fr':
      return 'fr-FR';
    case 'ru':
      return 'ru-RU';
    default:
      return 'en-GB';
  }
}

/** `/pricing` → `/pricing?lang=fr` (English keeps the bare URL). */
export function localizedPath(path: string, l: Locale): string {
  if (l === DEFAULT_LOCALE) return path;
  return `${path}${path.includes('?') ? '&' : '?'}${LOCALE_QUERY}=${l}`;
}
