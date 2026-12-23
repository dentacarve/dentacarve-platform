import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import type { Guide } from '@/content/guides';
import type { ServiceContent } from '@/content/services';
import { fmt } from '@/lib/i18n/format';
import type { Messages } from '@/lib/i18n/messages';
import { getI18n } from '@/lib/i18n/server';
import {
  formatMoney,
  MARKET_CURRENCIES,
  type MarketingData,
  type MarketingTier,
  serviceCaseTypes,
  tierHours,
  tierLabel,
} from '@/lib/marketing/catalog';

type Blocks = Messages['marketing']['blocks'];

/** Tier name in the visitor's language ("Standard (24 h)" → "Standard" / "Стандарт"). */
export function tierName(b: Blocks, t: Pick<MarketingTier, 'code' | 'name'>): string {
  return (b.tierNames as Record<string, string>)[t.code] ?? tierLabel(t.name);
}

/** "24 h" in the visitor's language. */
export function tierHoursText(b: Blocks, t: Parameters<typeof tierHours>[0]): string {
  return fmt(b.hoursShort, { hours: tierHours(t).replace(/ h$/, '') });
}

export function basisText(b: Blocks, basis: string): string {
  return (b.basis as Record<string, string>)[basis] ?? '';
}

/** Turnaround tier cards (live tiers from the catalogue). */
export async function TierCards({
  tiers,
  dark = false,
}: {
  tiers: MarketingTier[];
  dark?: boolean;
}) {
  const b = (await getI18n()).m.marketing.blocks;
  return (
    <ul className="grid gap-5 md:grid-cols-3">
      {tiers.map((t) => {
        const rush = t.code === 'RUSH';
        const label = tierHoursText(b, t);
        const long = fmt(b.hoursLong, { hours: tierHours(t).replace(/ h$/, '') });
        const card = rush
          ? 'bg-pill text-ink shadow-card'
          : dark
            ? 'border border-on-dark/15 bg-on-dark/5'
            : 'border border-border bg-surface-raised shadow-card-soft';
        return (
          <li key={t.code} className={`flex flex-col gap-2 rounded-card-lg p-7 ${card}`}>
            <span
              className={`text-label font-semibold tracking-[0.08em] uppercase ${rush ? 'text-forest-800' : dark ? 'text-lime-300' : 'text-forest-700'}`}
            >
              {tierName(b, t)}
            </span>
            <span className="font-heading text-[44px] leading-none font-bold">{label}</span>
            <p
              className={`text-small ${rush ? 'text-forest-900' : dark ? 'text-on-dark' : 'text-ink-muted'}`}
            >
              {fmt(b.promisedWithin, { hours: long })}{' '}
              {(b.tierCopy as Record<string, string>)[t.code] ?? ''}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

/** Lowest live Standard price for a service, per market currency ("from ₹940 · $11"). */
export function fromPrice(data: MarketingData, service: ServiceContent, b: Blocks): string | null {
  const types = serviceCaseTypes(data, service);
  const parts: string[] = [];
  for (const cur of MARKET_CURRENCIES) {
    const prices = types.flatMap((c) =>
      c.byCurrency[cur].filter((p) => p.tierCode === 'STANDARD').map((p) => p.totalMinor / c.units),
    );
    if (prices.length) parts.push(formatMoney(Math.round(Math.min(...prices)), cur));
  }
  if (!parts.length) return null;
  const basis = types[0] ? basisText(b, types[0].basis) : '';
  return fmt(b.fromPrice, { prices: parts.join(' · '), basis }).trim();
}

export async function ServiceGrid({
  services,
  data,
}: {
  services: ServiceContent[];
  data: MarketingData;
}) {
  const b = (await getI18n()).m.marketing.blocks;
  return (
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
      {services.map((s) => {
        const price = fromPrice(data, s, b);
        return (
          <li key={s.slug}>
            <Link
              href={`/services/${s.slug}`}
              className="group flex h-full flex-col gap-2 rounded-card-lg border border-border bg-surface-raised p-6 text-ink no-underline shadow-card-soft hover:border-forest-700 hover:text-ink"
            >
              <h3 className="font-heading text-h-3 font-semibold">{s.shortName}</h3>
              <p className="text-small text-ink-muted">{s.description}</p>
              <span className="mt-auto pt-2 text-caption font-semibold text-forest-700">
                {price ?? b.seePricing}
              </span>
              <span className="inline-flex items-center gap-1 text-small font-semibold text-forest-700 group-hover:text-forest-950">
                {b.details} <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden />
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function StepList({
  steps,
}: {
  steps: readonly { id: string; name: string; text: string }[];
}) {
  return (
    <ol className="grid gap-5 md:grid-cols-5">
      {steps.map((s, i) => (
        <li
          key={s.id}
          id={s.id}
          className={`flex scroll-mt-6 flex-col gap-3 rounded-card-lg p-6 hyphens-auto shadow-card ${i === 2 ? 'bg-dark-card text-on-dark' : 'border border-border bg-surface-raised'}`}
        >
          <span className="flex size-8 items-center justify-center rounded-pill bg-lime-400 text-caption font-bold text-ink">
            {i + 1}
          </span>
          <h3 className="font-heading text-h-3 font-semibold">{s.name}</h3>
          <p className={`text-small ${i === 2 ? 'text-on-dark' : 'text-ink-muted'}`}>{s.text}</p>
        </li>
      ))}
    </ol>
  );
}

export async function GuideCards({ guides }: { guides: Guide[] }) {
  const b = (await getI18n()).m.marketing.blocks;
  return (
    <ul className="grid gap-5 md:grid-cols-3">
      {guides.map((g) => (
        <li key={g.slug}>
          <Link
            href={`/guides/${g.slug}`}
            className="flex h-full flex-col gap-2 rounded-card-lg border border-border bg-surface-raised p-6 text-ink no-underline shadow-card-soft hover:border-forest-700 hover:text-ink"
          >
            <span className="text-caption font-semibold text-forest-700">
              {fmt(b.guideMeta, { minutes: g.minutes })}
            </span>
            <h3 className="font-heading text-h-3 font-semibold">{g.title}</h3>
            <p className="text-small text-ink-muted">{g.summary}</p>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Notice shown when live prices could not be loaded. */
export async function OfflinePricesNote() {
  const b = (await getI18n()).m.marketing.blocks;
  return (
    <p
      role="note"
      className="mt-4 rounded-card border border-border bg-surface-raised px-4 py-3 text-small text-ink-muted"
    >
      {b.offlinePrices}
    </p>
  );
}
