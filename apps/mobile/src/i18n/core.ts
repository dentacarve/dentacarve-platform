/**
 * Mobile i18n core — pure TypeScript (no React Native imports) so the logic is
 * unit-tested in node. the earlier app has no i18n, so this is a tiny custom
 * t() with type-safe dotted keys instead of a library (no native deps).
 *
 *  - English is the source (locales/en); ar / fr / ru are typed as `Messages`,
 *    so a missing or extra key is a compile error.
 *  - Interpolation: "{{name}}". Missing params are left visible.
 *  - No plural engine: strings are written count-neutral ("Files: {{count}}").
 *  - Lookup falls back to English, then to the key itself (never crashes).
 */
import { en } from './locales/en';
import { ar } from './locales/ar';
import { fr } from './locales/fr';
import { ru } from './locales/ru';
import type { Messages } from './types';

export const LOCALES = ['en', 'ar', 'fr', 'ru'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';

export interface LocaleMeta {
  /** Name in its own language (switcher). */
  nativeName: string;
  /** English name (accessibility hint / admin). */
  englishName: string;
  rtl: boolean;
  /** BCP-47 tag for Intl dates/numbers. Arabic keeps Latin digits (case refs, teeth, money). */
  intl: string;
}

export const LOCALE_META: Record<Locale, LocaleMeta> = {
  en: { nativeName: 'English', englishName: 'English', rtl: false, intl: 'en-GB' },
  ar: { nativeName: 'العربية', englishName: 'Arabic', rtl: true, intl: 'ar-u-nu-latn' },
  fr: { nativeName: 'Français', englishName: 'French', rtl: false, intl: 'fr-FR' },
  ru: { nativeName: 'Русский', englishName: 'Russian', rtl: false, intl: 'ru-RU' },
};

export const DICTIONARIES: Record<Locale, Messages> = { en, ar, fr, ru };

export function isLocale(v: unknown): v is Locale {
  return typeof v === 'string' && (LOCALES as readonly string[]).includes(v);
}

/** "fr-CA" → "fr", "ar_AE" → "ar", "pt-BR" → null. */
export function matchLocale(tag: string | null | undefined): Locale | null {
  if (!tag) return null;
  const base = tag.trim().toLowerCase().split(/[-_]/)[0];
  return isLocale(base) ? base : null;
}

/**
 * Startup locale: an explicit choice saved on the device wins; otherwise the
 * first supported device language; otherwise English.
 */
export function resolveInitialLocale(
  saved: string | null | undefined,
  deviceTags: readonly (string | null | undefined)[],
): Locale {
  if (isLocale(saved)) return saved;
  for (const t of deviceTags) {
    const m = matchLocale(t);
    if (m) return m;
  }
  return DEFAULT_LOCALE;
}

/** Device language tags via the JS Intl API (Hermes) — no expo-localization needed. */
export function deviceLocaleTags(): string[] {
  try {
    const tag = Intl.DateTimeFormat().resolvedOptions().locale;
    return tag ? [tag] : [];
  } catch {
    return [];
  }
}

// ── Keys ──────────────────────────────────────────────────────────────

type Leaves<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];

/** Every translatable key, e.g. "common.cancel", "cases.detail.title". */
export type TKey = Leaves<Messages>;
export type TParams = Record<string, string | number | null | undefined>;

// ── State ─────────────────────────────────────────────────────────────

let current: Locale = DEFAULT_LOCALE;
const listeners = new Set<(l: Locale) => void>();

export function getLocale(): Locale {
  return current;
}

export function isRtlLocale(l: Locale = current): boolean {
  return LOCALE_META[l].rtl;
}

/** Does the native layout direction need to change for this locale? */
export function needsDirectionChange(isRTLNow: boolean, wantRTL: boolean): boolean {
  return isRTLNow !== wantRTL;
}

/** Changes the active language (persisting / RTL / reload live in the RN layer). */
export function setLocale(l: Locale): void {
  if (l === current) return;
  current = l;
  listeners.forEach((fn) => fn(l));
}

export function subscribeLocale(fn: (l: Locale) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// ── Lookup ────────────────────────────────────────────────────────────

function lookup(dict: unknown, key: string): string | undefined {
  let node: unknown = dict;
  for (const part of key.split('.')) {
    if (node == null || typeof node !== 'object') return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === 'string' ? node : undefined;
}

export function interpolate(template: string, params?: TParams): string {
  if (!params) return template;
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (whole, name: string) => {
    const v = params[name];
    return v == null ? whole : String(v);
  });
}

/** Translate a key in the active (or given) locale. */
export function t(key: TKey, params?: TParams, locale: Locale = current): string {
  return tDynamic(key, params, locale) ?? key;
}

/**
 * For keys built at runtime (status codes, enum values): undefined when no
 * language has it, so callers can fall back to server text.
 */
export function tDynamic(
  key: string,
  params?: TParams,
  locale: Locale = current,
): string | undefined {
  const s = lookup(DICTIONARIES[locale], key) ?? lookup(DICTIONARIES.en, key);
  return s === undefined ? undefined : interpolate(s, params);
}

/** Has this exact key in the given dictionary (tests / dynamic lookups). */
export function hasKey(key: string, locale: Locale = current): boolean {
  return lookup(DICTIONARIES[locale], key) !== undefined;
}

// ── Formatting (dates / numbers) ──────────────────────────────────────

export function intlTag(l: Locale = current): string {
  return LOCALE_META[l].intl;
}

/**
 * Locale for money: English keeps the original en-US style ($22, €40) and
 * INR always uses Indian lakh/crore grouping (₹2,00,000) whatever the language.
 */
export function moneyLocale(currency: string | null | undefined, l: Locale = current): string {
  if ((currency ?? '').toUpperCase() === 'INR') return 'en-IN';
  return l === 'en' ? 'en-US' : LOCALE_META[l].intl;
}

export function formatNumber(
  n: number,
  opts?: Intl.NumberFormatOptions,
  l: Locale = current,
): string {
  try {
    return new Intl.NumberFormat(l === 'en' ? 'en-US' : intlTag(l), opts).format(n);
  } catch {
    return String(n);
  }
}

export function formatDateIntl(
  d: Date,
  opts: Intl.DateTimeFormatOptions,
  l: Locale = current,
): string {
  try {
    return new Intl.DateTimeFormat(intlTag(l), opts).format(d);
  } catch {
    return d.toDateString();
  }
}

// ── Profile sync (User.locale on the server drives push / e-mail templates) ──

export type ProfileLocaleAction =
  { kind: 'push'; locale: Locale } | { kind: 'adopt'; locale: Locale } | null;

/**
 * What to do when a signed-in profile loads or the language changes:
 *  - an explicit choice on this device wins → push it to the profile;
 *  - no choice here but the profile has another supported language (picked on
 *    another device) → adopt it;
 *  - otherwise push the language the user is actually seeing, so server
 *    notifications match the app.
 */
export function profileLocaleAction(
  saved: Locale | null,
  current: Locale,
  server: string | null | undefined,
): ProfileLocaleAction {
  const serverLocale = matchLocale(server);
  if (saved)
    return serverLocale === saved && server === saved ? null : { kind: 'push', locale: saved };
  if (serverLocale && serverLocale !== DEFAULT_LOCALE && serverLocale !== current)
    return { kind: 'adopt', locale: serverLocale };
  return server === current ? null : { kind: 'push', locale: current };
}
