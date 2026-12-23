import { COUNTRIES, countryDisplayName, matchesCountryQuery } from '../src/lib/countries';

const india = COUNTRIES.find((c) => c.code === 'IN')!;

describe('countryDisplayName', () => {
  it('keeps the English name for English', () => {
    expect(countryDisplayName('IN', 'India', 'en-GB')).toBe('India');
  });

  it('localises with Intl.DisplayNames when available', () => {
    const hasDN = typeof (Intl as { DisplayNames?: unknown }).DisplayNames === 'function';
    const fr = countryDisplayName('IN', 'India', 'fr-FR');
    const ru = countryDisplayName('DE', 'Germany', 'ru-RU');
    const ar = countryDisplayName('IN', 'India', 'ar-u-nu-latn');
    if (hasDN) {
      expect(fr).toBe('Inde');
      expect(ru).toBe('Германия');
      expect(ar).not.toBe('India');
    } else {
      expect([fr, ru, ar]).toEqual(['India', 'Germany', 'India']);
    }
  });

  it('falls back to English when Intl.DisplayNames is missing', () => {
    const original = (Intl as { DisplayNames?: unknown }).DisplayNames;
    (Intl as { DisplayNames?: unknown }).DisplayNames = undefined;
    try {
      // Fresh tag so the module cache doesn't hold a constructed instance.
      expect(countryDisplayName('IN', 'India', 'fr-CA')).toBe('India');
    } finally {
      (Intl as { DisplayNames?: unknown }).DisplayNames = original;
    }
  });

  it('falls back to English for an unknown code', () => {
    expect(countryDisplayName('AA', 'Nowhere', 'fr-FR')).toBe('Nowhere');
  });
});

describe('matchesCountryQuery', () => {
  it('matches localised, English, ISO and dial', () => {
    expect(matchesCountryQuery(india, 'ind', 'fr-FR')).toBe(true);
    expect(matchesCountryQuery(india, 'india', 'ru-RU')).toBe(true);
    expect(matchesCountryQuery(india, 'IN', 'ru-RU')).toBe(true);
    expect(matchesCountryQuery(india, '91', 'en-GB')).toBe(true);
    expect(matchesCountryQuery(india, '', 'en-GB')).toBe(true);
    expect(matchesCountryQuery(india, 'germ', 'en-GB')).toBe(false);
  });
});
