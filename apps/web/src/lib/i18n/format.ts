import { formatMoney } from '@dd/shared';
import { intlLocale, type Locale } from './config';

/**
 * Message interpolation: "Back in {hours}" + {hours: '2 h'}. Unknown
 * placeholders are left as-is so a missing value is visible, not silent.
 */
export function fmt(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** Placeholder names in a message ("{a} of {b}" → ["a","b"]), for the dictionary tests. */
export function placeholders(template: string): string[] {
  return [...template.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).sort();
}

/**
 * Plural forms. Messages that need one are objects keyed by Intl plural
 * category ({one, few, many, other, ...}); `other` is required.
 */
export type PluralForms = { other: string } & Partial<
  Record<'zero' | 'one' | 'two' | 'few' | 'many', string>
>;

export function plural(locale: Locale, n: number, forms: PluralForms): string {
  const cat = new Intl.PluralRules(intlLocale(locale)).select(n) as keyof PluralForms;
  return fmt(forms[cat] ?? forms.other, { count: formatNumber(locale, n) });
}

export function formatNumber(locale: Locale, n: number, opts?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(intlLocale(locale), opts).format(n);
}

/** Money in the viewer's language. Rupees always use Indian grouping (₹2,00,000). */
export function formatMoneyIn(
  locale: Locale,
  amountMinor: number | null | undefined,
  currency: string | null | undefined,
  compact = false,
): string {
  if (amountMinor === null || amountMinor === undefined || !currency) return '—';
  const loc = currency === 'INR' ? 'en-IN' : locale === 'en' ? 'en-US' : intlLocale(locale);
  return formatMoney({ amountMinor, currency }, loc, { compact });
}

const cache = new Map<string, Intl.DateTimeFormat>();
function dtf(locale: Locale, kind: 'date' | 'dateTime' | 'time' | 'month'): Intl.DateTimeFormat {
  const key = `${locale}:${kind}`;
  let f = cache.get(key);
  if (!f) {
    const opts: Intl.DateTimeFormatOptions =
      kind === 'date'
        ? { day: 'numeric', month: 'short', year: 'numeric' }
        : kind === 'dateTime'
          ? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }
          : kind === 'time'
            ? { hour: '2-digit', minute: '2-digit' }
            : { month: 'long', year: 'numeric' };
    f = new Intl.DateTimeFormat(intlLocale(locale), opts);
    cache.set(key, f);
  }
  return f;
}

const at = (iso: string | Date | null | undefined) =>
  iso ? (iso instanceof Date ? iso : new Date(iso)) : null;

/** Locale-bound formatters (dates, numbers, money). Server: formatters(locale); client: useFormat(). */
export function formatters(locale: Locale) {
  const d = (kind: Parameters<typeof dtf>[1]) => (iso: string | Date | null | undefined) => {
    const v = at(iso);
    return v ? dtf(locale, kind).format(v) : '—';
  };
  const rtf = new Intl.RelativeTimeFormat(intlLocale(locale), { numeric: 'auto', style: 'short' });
  return {
    locale,
    date: d('date'),
    dateTime: d('dateTime'),
    time: d('time'),
    month: d('month'),
    number: (n: number, opts?: Intl.NumberFormatOptions) => formatNumber(locale, n, opts),
    money: (
      minor: number | null | undefined,
      currency: string | null | undefined,
      compact = false,
    ) => formatMoneyIn(locale, minor, currency, compact),
    /** "5 min ago", "il y a 2 h"… */
    ago: (iso: string | null | undefined, now = Date.now()) => {
      if (!iso) return '—';
      const s = Math.round((new Date(iso).getTime() - now) / 1000);
      const a = Math.abs(s);
      if (a < 60) return rtf.format(0, 'second');
      if (a < 3600) return rtf.format(Math.trunc(s / 60), 'minute');
      if (a < 86400) return rtf.format(Math.trunc(s / 3600), 'hour');
      return rtf.format(Math.trunc(s / 86400), 'day');
    },
  };
}
export type Formatters = ReturnType<typeof formatters>;
