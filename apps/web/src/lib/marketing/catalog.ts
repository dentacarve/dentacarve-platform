import {
  monthlyCreditsCenti,
  PLAN_SEEDS,
  type PublicCatalogDto,
  type PublicPlanDto,
  TIER_SEEDS,
} from '@dd/shared';
import { cache } from 'react';
import { type ServiceContent, servicesFor } from '@/content/services';
import type { Locale } from '@/lib/i18n/config';
import { getLocale } from '@/lib/i18n/server';
import type { LivePrice } from '@/lib/seo/jsonld';
import { serverApi } from '@/lib/server/api';

/**
 * Live marketing data from the public API (GET /v1/public/catalog and
 * /v1/public/plans). Pages that use it revalidate every 5 minutes, so the
 * site stays static and fast while prices follow the admin price book.
 *
 * When the API is unreachable we never invent prices: case-type prices are
 * left out, tiers fall back to the seeded catalogue (durations only) and plans
 * to the seeded list, both flagged `live: false` so the page says so.
 */
export const MARKET_CURRENCIES = ['INR', 'USD'] as const;
export type MarketCurrency = (typeof MARKET_CURRENCIES)[number];

export interface MarketingTier {
  code: string;
  name: string;
  durationMinutes: number;
  minDurationMinutes: number | null;
  calendar: string;
}

export interface MarketingData {
  live: boolean;
  tiers: MarketingTier[];
  /** Catalogue per currency (null when that currency could not be loaded). */
  catalogs: Partial<Record<MarketCurrency, PublicCatalogDto>>;
  plans: PublicPlanDto[];
  plansLive: boolean;
  /** Enabled case-type codes, or null when unknown (API down: every service stays visible). */
  enabledCodes: Set<string> | null;
}

async function tryCatalog(
  currency: MarketCurrency,
  locale: Locale,
): Promise<PublicCatalogDto | null> {
  try {
    return await serverApi({ locale }).publicApi.catalog(currency);
  } catch {
    return null;
  }
}

async function loadPlans(locale: Locale): Promise<{ plans: PublicPlanDto[]; live: boolean }> {
  try {
    const plans = await serverApi({ locale }).publicApi.plans('INR');
    return { plans: [...plans].sort((a, b) => a.sortOrder - b.sortOrder), live: true };
  } catch {
    const plans = PLAN_SEEDS.filter((p) => p.visibility === 'PUBLIC')
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((p): PublicPlanDto => ({
        code: p.code,
        name: p.name,
        period: p.period,
        currency: p.currency,
        priceMinor: p.priceMinor,
        prices: { [p.currency]: p.priceMinor },
        includedCreditsCenti: p.includedCreditsCenti,
        monthlyCreditsCenti: monthlyCreditsCenti(p.period, p.includedCreditsCenti),
        includedTierCodes: [],
        highlights: p.perks,
        sortOrder: p.sortOrder,
      }));
    return { plans, live: false };
  }
}

export const getMarketingData = cache(async (): Promise<MarketingData> => {
  // Tier, case-type and plan names come back translated for the visitor's language.
  const locale = await getLocale();
  const [inr, usd, plans] = await Promise.all([
    tryCatalog('INR', locale),
    tryCatalog('USD', locale),
    loadPlans(locale),
  ]);
  const any = inr ?? usd;
  const catalogs: MarketingData['catalogs'] = {};
  if (inr) catalogs.INR = inr;
  if (usd) catalogs.USD = usd;
  return {
    live: !!any,
    tiers: any
      ? any.tiers
      : TIER_SEEDS.map((t) => ({
          code: t.code,
          name: t.name,
          durationMinutes: t.durationMinutes,
          minDurationMinutes: t.minDurationMinutes ?? null,
          calendar: t.calendar,
        })),
    catalogs,
    plans: plans.plans,
    plansLive: plans.live,
    enabledCodes: any ? new Set(any.caseTypes.map((c) => c.code)) : null,
  };
});

/** Services we currently offer (all of them when the catalogue is unknown). */
export function offeredServices(data: MarketingData, locale: Locale = 'en'): ServiceContent[] {
  const enabled = data.enabledCodes;
  const all = servicesFor(locale);
  return enabled ? all.filter((s) => s.caseTypeCodes.some((c) => enabled.has(c))) : all;
}

export function isOffered(data: MarketingData, service: ServiceContent): boolean {
  return !data.enabledCodes || service.caseTypeCodes.some((c) => data.enabledCodes!.has(c));
}

/** Case types of a service with live prices, per currency. */
export function serviceCaseTypes(data: MarketingData, service: ServiceContent) {
  const base = data.catalogs.INR ?? data.catalogs.USD;
  if (!base) return [];
  return base.caseTypes
    .filter((c) => service.caseTypeCodes.includes(c.code))
    .map((c) => ({
      ...c,
      byCurrency: Object.fromEntries(
        MARKET_CURRENCIES.map((cur) => [
          cur,
          data.catalogs[cur]?.caseTypes.find((x) => x.code === c.code)?.prices ?? [],
        ]),
      ) as Record<MarketCurrency, { tierCode: string; totalMinor: number }[]>,
    }));
}

/** Flattened live prices for a service (JSON-LD offers). */
export function servicePrices(data: MarketingData, service: ServiceContent): LivePrice[] {
  return serviceCaseTypes(data, service).flatMap((c) =>
    MARKET_CURRENCIES.flatMap((cur) =>
      c.byCurrency[cur].map((p) => ({ currency: cur, totalMinor: p.totalMinor })),
    ),
  );
}

export function formatMoney(minor: number, currency: string): string {
  const digits =
    new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
      .maximumFractionDigits ?? 2;
  const major = minor / 10 ** digits;
  return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en', {
    style: 'currency',
    currency,
    maximumFractionDigits: Number.isInteger(major) ? 0 : digits,
  }).format(major);
}

/** "24 h", "2–3 h" from tier minutes. */
export function tierHours(t: Pick<MarketingTier, 'durationMinutes' | 'minDurationMinutes'>) {
  const h = (m: number) => (m % 60 ? (m / 60).toFixed(1) : String(m / 60));
  return t.minDurationMinutes
    ? `${h(t.minDurationMinutes)}–${h(t.durationMinutes)} h`
    : `${h(t.durationMinutes)} h`;
}

/** "Standard (24 h)" → "Standard". */
export const tierLabel = (name: string) => name.split(' (')[0] ?? name;

export const BASIS_LABEL: Record<string, string> = {
  PER_UNIT: 'per tooth',
  PER_ARCH: 'per arch',
  PER_CASE: 'per case',
};
