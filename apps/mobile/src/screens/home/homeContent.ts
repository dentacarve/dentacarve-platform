/**
 * Home / landing content and the pure helpers behind it (no React Native
 * imports, unit-tested). Copy follows design/project/brand/Landing.dc.html,
 * trimmed for a phone. Live case types, tiers and list prices come from the
 * unauthenticated GET /v1/public/catalog (the same endpoint as the web
 * /pricing page); the fallbacks below are only shown when it can't be reached.
 */
import type { PublicCatalogDto } from '@dd/shared';
import { currencyForCountry, formatPriceShort, formatTurnaround } from '../../lib/format';
import { t } from '../../i18n/core';

/*
 * Copy lives in the i18n dictionaries (home.*); the lists below are functions
 * so they re-read the active language on every render.
 */

export type UspIcon = 'app' | 'chat' | 'clock' | 'zap' | 'shield' | 'scan';

export interface Usp {
  icon: UspIcon;
  title: string;
  body: string;
}

const USP_ICONS: readonly UspIcon[] = ['app', 'chat', 'clock', 'zap', 'shield', 'scan'];

export function usps(): Usp[] {
  return USP_ICONS.map((icon) => ({
    icon,
    title: t(`home.usp.${icon}.title`),
    body: t(`home.usp.${icon}.body`),
  }));
}

export interface Step {
  title: string;
  body: string;
}

const STEP_KEYS = ['upload', 'design', 'preview', 'pay'] as const;

export function steps(): Step[] {
  return STEP_KEYS.map((k) => ({
    title: t(`home.steps.${k}.title`),
    body: t(`home.steps.${k}.body`),
  }));
}

export interface Faq {
  q: string;
  a: string;
}

const FAQ_KEYS = ['scanners', 'pay', 'changes', 'clock', 'data'] as const;

export function faqs(): Faq[] {
  return FAQ_KEYS.map((k) => ({ q: t(`home.faq.${k}.q`), a: t(`home.faq.${k}.a`) }));
}

export interface TierCard {
  code: string;
  name: string;
  /** "24 h", "2–3 h" */
  turnaround: string;
  /** "from ₹1,200" when the catalogue is priced, else null. */
  fromPrice: string | null;
  /** True when the tier runs round the clock. */
  allDay: boolean;
}

/** Shown when the catalogue can't be fetched (offline, demo mode). No prices. */
export function fallbackTiers(): TierCard[] {
  return [
    {
      code: 'STANDARD',
      name: t('home.tiers.STANDARD'),
      turnaround: formatTurnaround(1440),
      fromPrice: null,
      allDay: true,
    },
    {
      code: 'EXPRESS',
      name: t('home.tiers.EXPRESS'),
      turnaround: formatTurnaround(480),
      fromPrice: null,
      allDay: true,
    },
    {
      code: 'RUSH',
      name: t('home.tiers.RUSH'),
      turnaround: formatTurnaround(180, 120),
      fromPrice: null,
      allDay: false,
    },
  ];
}

const CASE_TYPE_KEYS = [
  'crowns',
  'bridges',
  'implantCrowns',
  'inlays',
  'veneers',
  'nightGuards',
] as const;

export function fallbackCaseTypes(): string[] {
  return CASE_TYPE_KEYS.map((k) => t(`home.caseTypes.${k}`));
}

/** Tier cards from the public catalogue, fastest last (catalogue sort order). */
export function tierCards(catalog: PublicCatalogDto | null | undefined): TierCard[] {
  if (!catalog || catalog.tiers.length === 0) return fallbackTiers();
  return [...catalog.tiers]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((tier) => {
      let min: number | null = null;
      if (catalog.priced) {
        for (const ct of catalog.caseTypes) {
          for (const p of ct.prices) {
            if (p.tierCode === tier.code && (min === null || p.totalMinor < min))
              min = p.totalMinor;
          }
        }
      }
      return {
        code: tier.code,
        name: tier.name,
        turnaround: formatTurnaround(tier.durationMinutes, tier.minDurationMinutes),
        fromPrice:
          min === null
            ? null
            : t('home.fromPrice', { price: formatPriceShort(min, catalog.currency) }),
        allDay: tier.calendar === '24x7',
      };
    });
}

/** Case type names from the catalogue, or the fallback list. */
export function caseTypeNames(catalog: PublicCatalogDto | null | undefined): string[] {
  const names = catalog?.caseTypes.map((c) => c.name).filter(Boolean) ?? [];
  return names.length ? names : fallbackCaseTypes();
}

/** "en-IN" / "en_IN" / "hi-Latn-IN" → "IN"; null when the locale has no region. */
export function regionFromLocale(locale: string | null | undefined): string | null {
  if (!locale) return null;
  const parts = locale.replace(/_/g, '-').split('-');
  for (let i = parts.length - 1; i > 0; i--) {
    const p = parts[i]!;
    if (/^[A-Za-z]{2}$/.test(p)) return p.toUpperCase();
  }
  return null;
}

/**
 * Currency for the price list: the signed-in user's country wins, else the
 * device region, else INR (DentaCarve's home market).
 */
export function homeCurrency(
  userCountry: string | null | undefined,
  deviceLocale: string | null | undefined,
): string {
  const country = userCountry || regionFromLocale(deviceLocale);
  return country ? currencyForCountry(country) : 'INR';
}
