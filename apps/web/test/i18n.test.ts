import { describe, expect, it } from 'vitest';
import { SERVICES, servicesFor } from '@/content/services';
import {
  dirOf,
  intlLocale,
  LOCALES,
  localizedPath,
  negotiateLocale,
  resolveLocale,
  toLocale,
} from '@/lib/i18n/config';
import { fmt, formatMoneyIn, formatters, placeholders, plural } from '@/lib/i18n/format';
import { MESSAGES } from '@/lib/i18n/messages';
import { buildMetadata, languageAlternates } from '@/lib/seo/metadata';

/** Flatten a dictionary to "a.b.0.c" → string. */
function flatten(v: unknown, prefix = '', out: Record<string, unknown> = {}) {
  if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) flatten(x, prefix ? `${prefix}.${k}` : k, out);
  } else out[prefix] = v;
  return out;
}

const EN = flatten(MESSAGES.en);
const others = LOCALES.filter((l) => l !== 'en');

describe('dictionaries', () => {
  it('English has no leftover scaffolding', () => {
    expect(Object.keys(EN).filter((k) => k.endsWith('_placeholder'))).toEqual([]);
  });

  it.each(others)('%s has exactly the English key set', (l) => {
    const keys = Object.keys(flatten(MESSAGES[l])).sort();
    expect(keys).toEqual(Object.keys(EN).sort());
  });

  it.each(LOCALES)('%s has no empty or non-string values', (l) => {
    const bad = Object.entries(flatten(MESSAGES[l])).filter(
      ([, v]) => typeof v !== 'string' || !v.trim(),
    );
    expect(bad).toEqual([]);
  });

  it.each(others)('%s uses the same placeholders as English', (l) => {
    const flat = flatten(MESSAGES[l]) as Record<string, string>;
    const mismatched = Object.entries(EN as Record<string, string>)
      .filter(([k, en]) => placeholders(en).join() !== placeholders(flat[k] ?? '').join())
      .map(([k]) => k);
    expect(mismatched).toEqual([]);
  });

  it.each(others)('%s keeps the brand untranslated in the home title', (l) => {
    expect(MESSAGES[l].marketing.meta.home.title).toContain(
      MESSAGES.en.marketing.meta.home.title.split(':')[0]!,
    );
  });

  it.each(others)('%s service overlays match the English structure', (l) => {
    for (const [en, tr] of SERVICES.map((s, i) => [s, servicesFor(l)[i]!] as const)) {
      expect(tr.slug).toBe(en.slug);
      expect(tr.caseTypeCodes).toEqual(en.caseTypeCodes);
      for (const k of ['scope', 'inputs', 'outputs', 'notes', 'faqs'] as const)
        expect(tr[k].length, `${l} ${en.slug} ${k}`).toBe(en[k].length);
    }
  });
});

describe('locale detection', () => {
  it('normalises tags', () => {
    expect(toLocale('fr-CA')).toBe('fr');
    expect(toLocale('AR_sa')).toBe('ar');
    expect(toLocale('de')).toBeNull();
    expect(toLocale(undefined)).toBeNull();
  });

  it('negotiates Accept-Language by quality, then order', () => {
    expect(negotiateLocale('de-DE,de;q=0.9,ru;q=0.8,en;q=0.7')).toBe('ru');
    expect(negotiateLocale('en;q=0.5, ar-AE;q=0.9')).toBe('ar');
    expect(negotiateLocale('fr-FR, en')).toBe('fr');
    expect(negotiateLocale('de, ja')).toBeNull();
    expect(negotiateLocale('*;q=0')).toBeNull();
    expect(negotiateLocale('')).toBeNull();
  });

  it('applies the precedence query > cookie > header > English', () => {
    expect(resolveLocale({ query: 'ru', cookie: 'fr', acceptLanguage: 'ar' })).toBe('ru');
    expect(resolveLocale({ query: 'xx', cookie: 'fr', acceptLanguage: 'ar' })).toBe('fr');
    expect(resolveLocale({ cookie: 'zz', acceptLanguage: 'ar-EG,ar;q=0.9' })).toBe('ar');
    expect(resolveLocale({ acceptLanguage: 'de' })).toBe('en');
    expect(resolveLocale({})).toBe('en');
  });

  it('marks Arabic right-to-left', () => {
    expect(dirOf('ar')).toBe('rtl');
    expect(dirOf('ru')).toBe('ltr');
  });
});

describe('formatting', () => {
  it('interpolates and keeps unknown placeholders visible', () => {
    expect(fmt('Back in {hours}', { hours: '2 h' })).toBe('Back in 2 h');
    expect(fmt('{a} and {b}', { a: 1 })).toBe('1 and {b}');
  });

  it('keeps Indian grouping for rupees in every language', () => {
    for (const l of LOCALES) expect(formatMoneyIn(l, 20_000_000, 'INR')).toContain('2,00,000');
  });

  it('formats other currencies and dates in the visitor language', () => {
    expect(formatMoneyIn('fr', 123_456, 'USD')).toMatch(/1\s?234,56/);
    expect(formatters('ru').date('2027-01-08T10:00:00Z')).toMatch(/янв/);
    // Arabic keeps Latin digits.
    expect(formatters('ar').date('2027-01-08T10:00:00Z')).toMatch(/2027/);
    expect(intlLocale('ar')).toContain('nu-latn');
  });

  it('picks plural forms per language', () => {
    const ru = {
      one: '{count} случай',
      few: '{count} случая',
      many: '{count} случаев',
      other: '{count} случая',
    };
    expect(plural('ru', 1, ru)).toBe('1 случай');
    expect(plural('ru', 3, ru)).toBe('3 случая');
    expect(plural('ru', 5, ru)).toBe('5 случаев');
    expect(plural('en', 2, { one: '{count} case', other: '{count} cases' })).toBe('2 cases');
  });
});

describe('SEO alternates', () => {
  it('builds hreflang alternates with x-default', () => {
    expect(languageAlternates('/pricing')).toEqual({
      en: '/pricing',
      ar: '/pricing?lang=ar',
      fr: '/pricing?lang=fr',
      ru: '/pricing?lang=ru',
      'x-default': '/pricing',
    });
    expect(localizedPath('/a?x=1', 'fr')).toBe('/a?x=1&lang=fr');
  });

  it('sets a per-language canonical and og:locale', () => {
    const m = buildMetadata({ path: '/faq', title: 'FAQ', description: 'x', locale: 'ar' });
    expect(m.alternates?.canonical).toBe('/faq?lang=ar');
    expect(m.openGraph).toMatchObject({ locale: 'ar_AE', url: '/faq?lang=ar' });
  });
});
