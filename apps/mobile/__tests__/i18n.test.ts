import {
  coverageLabel as sharedCoverageLabel,
  customerStatusLabel as sharedStatusLabel,
  formatSla as sharedSla,
  paySheetCopy as sharedPaySheetCopy,
  teethLabel as sharedTeethLabel,
  type PaySheetCopyInput,
} from '@dd/shared';
import {
  DICTIONARIES,
  LOCALES,
  getLocale,
  interpolate,
  matchLocale,
  moneyLocale,
  needsDirectionChange,
  profileLocaleAction,
  resolveInitialLocale,
  setLocale,
  subscribeLocale,
  t,
  tDynamic,
  type Locale,
} from '../src/i18n/core';
import {
  coverageLabel,
  formatDate,
  formatPrice,
  formatSla,
  groupByDay,
  paySheetCopy,
  statusLabel,
  teethLabel,
} from '../src/i18n/localized';

/** Flatten a dictionary into dotted key → string. */
function flatten(obj: unknown, prefix = '', out: Record<string, unknown> = {}) {
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object') flatten(v, key, out);
    else out[key] = v;
  }
  return out;
}

const flat = Object.fromEntries(LOCALES.map((l) => [l, flatten(DICTIONARIES[l])])) as Record<
  Locale,
  Record<string, unknown>
>;
const placeholders = (s: string) => [...s.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]).sort();

afterEach(() => setLocale('en'));

describe('dictionaries', () => {
  const enKeys = Object.keys(flat.en).sort();

  it('English has a substantial set of keys', () => {
    expect(enKeys.length).toBeGreaterThan(300);
  });

  it.each(['ar', 'fr', 'ru'] as const)('%s has exactly the English keys', (l) => {
    const keys = Object.keys(flat[l]).sort();
    expect(keys.filter((k) => !flat.en[k] && flat.en[k] !== '')).toEqual([]);
    expect(enKeys.filter((k) => !(k in flat[l]))).toEqual([]);
    expect(keys).toEqual(enKeys);
  });

  it.each(LOCALES)('%s has no empty or non-string values', (l) => {
    const bad = Object.entries(flat[l]).filter(([, v]) => typeof v !== 'string' || !v.trim());
    expect(bad.map(([k]) => k)).toEqual([]);
  });

  it.each(['ar', 'fr', 'ru'] as const)('%s interpolation placeholders match English', (l) => {
    const mismatched = enKeys.filter(
      (k) =>
        JSON.stringify(placeholders(flat.en[k] as string)) !==
        JSON.stringify(placeholders(flat[l][k] as string)),
    );
    expect(mismatched).toEqual([]);
  });
});

describe('t()', () => {
  it('translates in the active locale and re-reads on switch', () => {
    expect(t('common.actions.cancel')).toBe('Cancel');
    setLocale('fr');
    expect(t('common.actions.cancel')).toBe('Annuler');
    setLocale('ru');
    expect(t('common.actions.cancel')).toBe('Отмена');
    setLocale('ar');
    expect(t('common.actions.cancel')).toBe('إلغاء');
  });

  it('interpolates and leaves unknown placeholders visible', () => {
    expect(t('common.sla.dueIn', { time: '2 h' })).toBe('Due in 2 h');
    expect(interpolate('Hi {{name}} {{x}}', { name: 'Dr A' })).toBe('Hi Dr A {{x}}');
  });

  it('dynamic keys fall back to undefined, never throw', () => {
    expect(tDynamic('common.status.IN_DESIGN')).toBe('In design');
    expect(tDynamic('common.status.NOPE')).toBeUndefined();
  });

  it('notifies subscribers once per change', () => {
    const seen: Locale[] = [];
    const off = subscribeLocale((l) => seen.push(l));
    setLocale('fr');
    setLocale('fr');
    setLocale('en');
    off();
    setLocale('ru');
    expect(seen).toEqual(['fr', 'en']);
    expect(getLocale()).toBe('ru');
  });
});

describe('language switcher logic', () => {
  it('maps device tags to supported languages', () => {
    expect(matchLocale('fr-CA')).toBe('fr');
    expect(matchLocale('ar_AE')).toBe('ar');
    expect(matchLocale('ru')).toBe('ru');
    expect(matchLocale('pt-BR')).toBeNull();
    expect(matchLocale(undefined)).toBeNull();
  });

  it('saved choice wins, then device language, then English', () => {
    expect(resolveInitialLocale('ru', ['fr-FR'])).toBe('ru');
    expect(resolveInitialLocale(null, ['de-DE', 'ar-SA'])).toBe('ar');
    expect(resolveInitialLocale('xx', ['fr-BE'])).toBe('fr');
    expect(resolveInitialLocale(undefined, ['de-DE'])).toBe('en');
    expect(resolveInitialLocale(undefined, [])).toBe('en');
  });

  it('only Arabic needs an RTL direction change', () => {
    expect(needsDirectionChange(false, true)).toBe(true);
    expect(needsDirectionChange(true, false)).toBe(true);
    expect(needsDirectionChange(false, false)).toBe(false);
  });

  it('syncs the profile language', () => {
    // explicit device choice → push it
    expect(profileLocaleAction('fr', 'fr', 'en')).toEqual({ kind: 'push', locale: 'fr' });
    expect(profileLocaleAction('fr', 'fr', 'fr')).toBeNull();
    // no choice here, profile picked on another device → adopt it
    expect(profileLocaleAction(null, 'en', 'ru')).toEqual({ kind: 'adopt', locale: 'ru' });
    // no choice anywhere → profile follows what the user sees
    expect(profileLocaleAction(null, 'ar', 'en')).toEqual({ kind: 'push', locale: 'ar' });
    expect(profileLocaleAction(null, 'en', 'en')).toBeNull();
  });
});

describe('locale-aware helpers', () => {
  const NOW = new Date('2026-12-12T10:00:00Z');
  const due = new Date(NOW.getTime() + 48 * 60_000).toISOString();

  it('English output is exactly the shared helpers’', () => {
    expect(statusLabel('ON_HOLD')).toBe(sharedStatusLabel('ON_HOLD'));
    expect(formatSla(due, 'IN_DESIGN', NOW)).toEqual(sharedSla(due, 'IN_DESIGN', NOW));
    expect(teethLabel([24, 25, 26])).toBe(sharedTeethLabel([24, 25, 26]));
    expect(formatPrice(250000, 'INR')).toBe('₹2,500');
    expect(formatPrice(2200, 'USD')).toBe('$22');
    expect(formatDate('2027-01-12T10:00:00Z')).toBe('12 Jan 2027');
  });

  it('translates statuses, SLA and teeth but keeps FDI numbers', () => {
    setLocale('fr');
    expect(statusLabel('PREVIEW_READY')).toBe('Aperçu prêt');
    expect(statusLabel('SOMETHING_NEW', 'Server label')).toBe('Server label');
    expect(formatSla(due, 'IN_DESIGN', NOW).label).toBe('Échéance dans 0 h 48 min');
    expect(teethLabel([24, 25, 26])).toBe('dents 24–26');
    setLocale('ru');
    expect(teethLabel([16])).toBe('зуб 16');
    setLocale('ar');
    expect(teethLabel([])).toBe('قوس كامل');
    expect(formatSla(due, 'ON_HOLD', NOW).label).toBe('المؤقت متوقف');
  });

  it('INR keeps Indian grouping in every language; others follow the locale', () => {
    for (const l of LOCALES) expect(moneyLocale('INR', l)).toBe('en-IN');
    setLocale('fr');
    expect(formatPrice(20000000, 'INR')).toBe('₹2,00,000');
    expect(formatPrice(125000, 'EUR')).toMatch(/1\s?250\s?€/);
    setLocale('ar');
    expect(formatPrice(20000000, 'INR')).toBe('₹2,00,000');
    expect(formatPrice(2200, 'USD')).toMatch(/22/); // Latin digits in Arabic
  });

  it('groups by day with translated headings', () => {
    setLocale('ru');
    const groups = groupByDay([{ createdAt: NOW.toISOString() }], NOW);
    expect(groups[0]?.title).toBe('Сегодня');
  });

  const inputs: PaySheetCopyInput[] = [
    { route: null, method: 'online', amount: '₹100' },
    { route: null, method: 'bank', amount: '₹100' },
    {
      route: { provider: 'STRIPE', routedProvider: 'STRIPE', simulated: false, bankTransfer: true },
      method: 'online',
      amount: '$22',
    },
    {
      route: {
        provider: 'RAZORPAY',
        routedProvider: 'RAZORPAY',
        simulated: false,
        bankTransfer: true,
      },
      method: 'online',
      amount: '₹100',
    },
    {
      route: { provider: 'TEST', routedProvider: 'STRIPE', simulated: true, bankTransfer: true },
      method: 'online',
      amount: '$22',
    },
    {
      route: { provider: 'TEST', routedProvider: 'TEST', simulated: false, bankTransfer: false },
      method: 'online',
      amount: '$22',
    },
    {
      route: {
        provider: 'BANK_TRANSFER',
        routedProvider: 'BANK_TRANSFER',
        simulated: false,
        bankTransfer: true,
      },
      method: 'online',
      amount: '₹100',
    },
    { route: null, method: 'online', amount: '₹100', coveredByCredits: true },
    { route: null, method: 'online', amount: '₹100', verifying: true },
  ];

  it('pay sheet: English is the shared copy; other languages keep its structure', () => {
    for (const i of inputs) expect(paySheetCopy(i)).toEqual(sharedPaySheetCopy(i));
    for (const l of ['ar', 'fr', 'ru'] as const) {
      setLocale(l);
      for (const i of inputs) {
        const en = sharedPaySheetCopy(i);
        const tr = paySheetCopy(i);
        expect(tr.testMode).toBe(en.testMode);
        expect(tr.bankTransfer).toBe(en.bankTransfer);
        expect(tr.online === null).toBe(en.online === null);
        expect(tr.title).not.toBe(en.title);
        if (en.button.includes(i.amount)) expect(tr.button).toContain(i.amount);
      }
    }
  });

  it('coverage line: English identical, translated otherwise', () => {
    const fmt = (m: number) => `₹${m / 100}`;
    const cov = {
      status: 'PARTIAL' as const,
      coveredByCredits: false,
      debitCenti: 200,
      payMinor: 5000,
      memberDiscount: { planName: 'Pro', bps: 1000, amountMinor: 500 },
    };
    expect(coverageLabel(cov, fmt, 9000)).toEqual(sharedCoverageLabel(cov, fmt, 9000));
    setLocale('fr');
    expect(coverageLabel(cov, fmt, 9000).secondary).toBe(
      'Après 2 crédit(s) · Remise membre (Pro) −10 % · prix catalogue ₹90',
    );
  });
});
