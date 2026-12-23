/** Countries offered in the phone + onboarding pickers (India first = default). */
export interface Country {
  code: string;
  name: string;
  dial: string;
  flag: string;
}

export const COUNTRIES: Country[] = [
  { code: 'IN', name: 'India', dial: '+91', flag: '🇮🇳' },
  { code: 'GB', name: 'United Kingdom', dial: '+44', flag: '🇬🇧' },
  { code: 'US', name: 'United States', dial: '+1', flag: '🇺🇸' },
  { code: 'AE', name: 'United Arab Emirates', dial: '+971', flag: '🇦🇪' },
  { code: 'SA', name: 'Saudi Arabia', dial: '+966', flag: '🇸🇦' },
  { code: 'AU', name: 'Australia', dial: '+61', flag: '🇦🇺' },
  { code: 'CA', name: 'Canada', dial: '+1', flag: '🇨🇦' },
  { code: 'SG', name: 'Singapore', dial: '+65', flag: '🇸🇬' },
  { code: 'DE', name: 'Germany', dial: '+49', flag: '🇩🇪' },
  { code: 'FR', name: 'France', dial: '+33', flag: '🇫🇷' },
  { code: 'IE', name: 'Ireland', dial: '+353', flag: '🇮🇪' },
  { code: 'NL', name: 'Netherlands', dial: '+31', flag: '🇳🇱' },
  { code: 'NZ', name: 'New Zealand', dial: '+64', flag: '🇳🇿' },
  { code: 'ZA', name: 'South Africa', dial: '+27', flag: '🇿🇦' },
];

export const DEFAULT_COUNTRY: Country = COUNTRIES[0]!;

export function countryByCode(code: string | null | undefined): Country {
  return COUNTRIES.find((c) => c.code === code) ?? DEFAULT_COUNTRY;
}

// ── Localised names ───────────────────────────────────────────────────

type RegionNames = { of(code: string): string | undefined };
const regionNamesCache = new Map<string, RegionNames | null>();

function regionNames(intlTag: string): RegionNames | null {
  if (regionNamesCache.has(intlTag)) return regionNamesCache.get(intlTag)!;
  let rn: RegionNames | null = null;
  try {
    const DN = (Intl as unknown as { DisplayNames?: new (l: string[], o: object) => RegionNames })
      .DisplayNames;
    if (DN) rn = new DN([intlTag], { type: 'region', fallback: 'none' });
  } catch {
    rn = null; // older Hermes: no Intl.DisplayNames
  }
  regionNamesCache.set(intlTag, rn);
  return rn;
}

/**
 * Country name in the app language via Intl.DisplayNames ("Inde", "الهند",
 * "Индия"); the English name when the locale is English or the runtime lacks
 * Intl.DisplayNames. `intlTag` is LOCALE_META[locale].intl (e.g. "fr-FR").
 */
export function countryDisplayName(code: string, englishName: string, intlTag: string): string {
  if (!intlTag || intlTag.toLowerCase().startsWith('en')) return englishName;
  try {
    const n = regionNames(intlTag)?.of(code.toUpperCase());
    return n && n.toUpperCase() !== code.toUpperCase() ? n : englishName;
  } catch {
    return englishName;
  }
}

/** Search: matches the localised name, the English name, the ISO code or the dial code. */
export function matchesCountryQuery(c: Country, query: string, intlTag: string): boolean {
  const q = query.trim().toLocaleLowerCase();
  if (!q) return true;
  const local = countryDisplayName(c.code, c.name, intlTag).toLocaleLowerCase();
  return (
    local.includes(q) ||
    c.name.toLowerCase().includes(q) ||
    c.code.toLowerCase() === q ||
    c.dial.includes(q.replace(/^(\d)/, '+$1'))
  );
}
