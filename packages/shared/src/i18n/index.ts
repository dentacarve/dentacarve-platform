/**
 * Server-side / cross-app i18n primitives. The user's language lives in
 * User.locale ('en' | 'ar' | 'fr' | 'ru'); English is the source and the
 * fallback everywhere. Admin-entered display text (case types, tiers, plans,
 * Rx forms, reference lists) keeps English in its normal columns and the
 * other languages in a `translations` JSON column:
 *
 *   { "ar": { "name": "تاج" }, "fr": { "name": "Couronne" } }
 *
 * Mobile has its own typed t() dictionaries (apps/mobile/src/i18n); this
 * module is what the API (and web) use to resolve and apply a locale.
 */
import { z } from 'zod';

export const APP_LOCALES = ['en', 'ar', 'fr', 'ru'] as const;
export type AppLocale = (typeof APP_LOCALES)[number];
export const DEFAULT_APP_LOCALE: AppLocale = 'en';
/** Languages that have translations (everything except the English source). */
export const TRANSLATED_LOCALES = ['ar', 'fr', 'ru'] as const;
export type TranslatedLocale = (typeof TRANSLATED_LOCALES)[number];

export const APP_LOCALE_NAMES: Record<AppLocale, { english: string; native: string }> = {
  en: { english: 'English', native: 'English' },
  ar: { english: 'Arabic', native: 'العربية' },
  fr: { english: 'French', native: 'Français' },
  ru: { english: 'Russian', native: 'Русский' },
};

export function isAppLocale(v: unknown): v is AppLocale {
  return typeof v === 'string' && (APP_LOCALES as readonly string[]).includes(v);
}

export function isRtlLocale(locale: string | null | undefined): boolean {
  return matchAppLocale(locale) === 'ar';
}

/** "fr-CA" → "fr", "ar_AE" → "ar", "RU" → "ru", "pt-BR" → null. */
export function matchAppLocale(tag: string | null | undefined): AppLocale | null {
  if (!tag) return null;
  const base = tag.trim().toLowerCase().split(/[-_]/)[0];
  return isAppLocale(base) ? base : null;
}

/**
 * Best supported language from an Accept-Language header, honouring q
 * weights ("ru-RU,ru;q=0.9,en;q=0.8" → "ru"). Null when nothing matches.
 */
export function parseAcceptLanguage(header: string | null | undefined): AppLocale | null {
  if (!header) return null;
  const ranked = header
    .split(',')
    .map((part, i) => {
      const [tag, ...params] = part.trim().split(';');
      const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
      const weight = q ? Number(q.slice(2)) : 1;
      return { tag: tag ?? '', weight: Number.isFinite(weight) ? weight : 0, i };
    })
    .filter((x) => x.tag && x.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.i - b.i);
  for (const r of ranked) {
    const m = matchAppLocale(r.tag);
    if (m) return m;
  }
  return null;
}

/** Request language: the signed-in user's saved locale > Accept-Language > English. */
export function resolveLocale(input: {
  userLocale?: string | null;
  acceptLanguage?: string | null;
}): AppLocale {
  return (
    matchAppLocale(input.userLocale) ??
    parseAcceptLanguage(input.acceptLanguage) ??
    DEFAULT_APP_LOCALE
  );
}

// ── Translations JSON ─────────────────────────────────────────────────

/** {"ar": {"name": "…"}, …} — only ar/fr/ru keys; values are plain strings. */
export const TranslationsSchema = z
  .record(z.enum(TRANSLATED_LOCALES), z.record(z.string().max(120), z.string().max(4000)))
  .nullable();
export type Translations = Partial<Record<TranslatedLocale, Record<string, string>>>;

/** Safe read of a `translations` JSON column (bad shapes become {}). */
export function readTranslations(v: unknown): Translations {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: Translations = {};
  for (const l of TRANSLATED_LOCALES) {
    const m = (v as Record<string, unknown>)[l];
    if (!m || typeof m !== 'object' || Array.isArray(m)) continue;
    const clean: Record<string, string> = {};
    for (const [k, s] of Object.entries(m as Record<string, unknown>))
      if (typeof s === 'string' && s.trim()) clean[k] = s;
    if (Object.keys(clean).length) out[l] = clean;
  }
  return out;
}

/**
 * One translated string: translations[locale][key] when present and
 * non-empty, else the English fallback.
 */
export function translateText(
  translations: unknown,
  locale: string | null | undefined,
  key: string,
  fallback: string,
): string {
  const l = matchAppLocale(locale);
  if (!l || l === 'en') return fallback;
  return readTranslations(translations)[l]?.[key] ?? fallback;
}

/**
 * Copy of `row` with `fields` replaced by their translation for `locale`
 * (English kept for anything untranslated). The row itself is not changed.
 */
export function localizeFields<T extends object, K extends keyof T & string>(
  row: T & { translations?: unknown },
  locale: string | null | undefined,
  fields: readonly K[],
): T {
  const l = matchAppLocale(locale);
  if (!l || l === 'en') return row;
  const tr = readTranslations(row.translations)[l];
  if (!tr) return row;
  const out = { ...row } as T;
  for (const f of fields) {
    const v = tr[f];
    if (typeof v === 'string' && typeof row[f] === 'string')
      (out as Record<string, unknown>)[f] = v;
  }
  return out;
}

/** Plan perks: English array, translated as one perk per line. */
export function translatePerks(
  translations: unknown,
  locale: string | null | undefined,
  perks: readonly string[],
): string[] {
  const t = translateText(translations, locale, 'perks', '');
  if (!t) return [...perks];
  const lines = t
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  return lines.length ? lines : [...perks];
}

/** Placeholders ({name}) used in a template string, sorted and de-duplicated. */
export function placeholdersOf(text: string): string[] {
  return [...new Set([...text.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1]!))].sort();
}
export * from './status-labels';

// ── Catalogue helpers (case type inputs, Rx forms) ────────────────────

interface SlotLike {
  code: string;
  label: string;
}

/** Input slot labels from a case type's translations ('inputs.<code>.label'). */
export function localizeInputSlots<T extends SlotLike>(
  inputs: readonly T[],
  translations: unknown,
  locale: string | null | undefined,
): T[] {
  return inputs.map((s) => ({
    ...s,
    label: translateText(translations, locale, `inputs.${s.code}.label`, s.label),
  }));
}

interface RxFieldLike {
  key: string;
  label: string;
  help?: string;
  unit?: string;
  options?: { value: string; label: string }[];
}

/**
 * Rx form text from an RxFormVersion's translations: '<key>.label',
 * '<key>.help', '<key>.unit', '<key>.options.<value>'. Values, keys and rules
 * are untouched, so validation is identical in every language.
 */
export function localizeRxForm<F extends { fields: RxFieldLike[] }>(
  form: F,
  translations: unknown,
  locale: string | null | undefined,
): F {
  const l = matchAppLocale(locale);
  if (!l || l === 'en' || !readTranslations(translations)[l]) return form;
  const tt = (key: string, fallback: string) => translateText(translations, l, key, fallback);
  return {
    ...form,
    fields: form.fields.map((f) => ({
      ...f,
      label: tt(`${f.key}.label`, f.label),
      ...(f.help !== undefined ? { help: tt(`${f.key}.help`, f.help) } : {}),
      ...(f.unit !== undefined ? { unit: tt(`${f.key}.unit`, f.unit) } : {}),
      ...(f.options
        ? {
            options: f.options.map((o) => ({
              ...o,
              label: tt(`${f.key}.options.${o.value}`, o.label),
            })),
          }
        : {}),
    })),
  };
}
