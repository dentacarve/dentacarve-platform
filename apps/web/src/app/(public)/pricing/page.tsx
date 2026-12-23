import type { Metadata } from 'next';
import Link from 'next/link';
import { planPeriodMonths } from '@dd/shared';
import {
  basisText,
  OfflinePricesNote,
  TierCards,
  tierHoursText,
  tierName,
} from '@/components/marketing/blocks';
import { CtaBand } from '@/components/marketing/cta-band';
import { CtaLink, START_HREF } from '@/components/marketing/cta';
import { FaqList } from '@/components/marketing/faq-list';
import { PageHero } from '@/components/marketing/page-hero';
import { Section } from '@/components/marketing/section';
import { track } from '@/components/marketing/track';
import { faqGroupsFor } from '@/content/faq';
import { serviceForCaseType } from '@/content/services';
import { getI18n } from '@/lib/i18n/server';
import { formatMoney, getMarketingData, MARKET_CURRENCIES } from '@/lib/marketing/catalog';
import { localizedMetadata } from '@/lib/seo/localized';
import { PAGES } from '@/lib/seo/pages';

export async function generateMetadata(): Promise<Metadata> {
  return localizedMetadata('pricing');
}
export const revalidate = 300;

export default async function PricingPage() {
  const [data, { m, f, fmt }] = await Promise.all([getMarketingData(), getI18n()]);
  const t = m.marketing.pricing;
  const b = m.marketing.blocks;
  const credits = (centi: number) => f.number(centi / 100, { maximumFractionDigits: 1 });
  const per = (period: string) => {
    const months = planPeriodMonths(period);
    return months === 12
      ? t.period.year
      : months === 1
        ? t.period.month
        : fmt(t.period.months, { months });
  };
  const base = data.catalogs.INR ?? data.catalogs.USD;
  const tiers = data.tiers;
  const popular = data.plans.find((p) => p.code === 'CLINIC_PRO')?.code ?? data.plans[1]?.code;
  const paymentFaq = faqGroupsFor(m.marketing).find((g) => g.id === 'payment')?.items ?? [];

  return (
    <>
      <PageHero
        trail={[{ name: m.common.nav.pricing, path: PAGES.pricing.path }]}
        eyebrow={t.eyebrow}
        title={t.title}
        lead={<p>{t.lead}</p>}
      >
        <CtaLink href={START_HREF} cta="pricing_hero_start" arrow>
          {m.common.cta.sendCase}
        </CtaLink>
        <CtaLink href="#plans" cta="pricing_hero_plans" variant="ghostDark">
          {t.comparePlans}
        </CtaLink>
      </PageHero>

      <section
        id="per-case"
        aria-labelledby="per-case-title"
        className="mx-auto max-w-6xl scroll-mt-6 px-6 py-14"
        {...track('pricing_view', { placement: 'pricing_page' })}
      >
        <h2 id="per-case-title" className="font-heading text-[28px] font-bold md:text-[36px]">
          {t.perDesignTitle}
        </h2>
        <p className="mt-3 max-w-2xl text-body text-ink-muted">{t.perDesignBody}</p>
        {base ? (
          <div className="mt-8 overflow-x-auto rounded-card-lg border border-border bg-surface-raised shadow-card-soft">
            <table className="w-full min-w-[720px] text-start text-small">
              <caption className="sr-only">{t.tableCaption}</caption>
              <thead className="bg-forest-950 text-on-dark">
                <tr>
                  <th scope="col" className="px-5 py-3 font-semibold">
                    {t.designType}
                  </th>
                  {tiers.map((tier) => (
                    <th key={tier.code} scope="col" className="px-5 py-3 font-semibold">
                      {tierName(b, tier)}
                      <span className="block text-caption font-normal text-on-dark">
                        {tierHoursText(b, tier)}
                      </span>
                    </th>
                  ))}
                  <th scope="col" className="px-5 py-3 font-semibold">
                    {t.planCredits}
                  </th>
                </tr>
              </thead>
              <tbody>
                {base.caseTypes.map((c) => {
                  const service = serviceForCaseType(c.code);
                  return (
                    <tr key={c.code} className="border-t border-border align-top">
                      <th scope="row" className="px-5 py-4 font-semibold text-ink">
                        {service ? (
                          <Link href={`/services/${service.slug}`}>{c.name}</Link>
                        ) : (
                          c.name
                        )}
                        <span className="block text-caption font-normal text-ink-muted">
                          {c.units > 1
                            ? fmt(t.priceForUnits, { units: c.units, basis: basisText(b, c.basis) })
                            : fmt(t.priceBasis, { basis: basisText(b, c.basis) })}
                        </span>
                      </th>
                      {tiers.map((tier) => {
                        const cells = MARKET_CURRENCIES.map((cur) => {
                          const row = data.catalogs[cur]?.caseTypes.find((x) => x.code === c.code);
                          const p = row?.prices.find((x) => x.tierCode === tier.code);
                          return p ? formatMoney(p.totalMinor, cur) : null;
                        }).filter((v): v is string => !!v);
                        return (
                          <td key={tier.code} className="px-5 py-4">
                            {cells.length ? (
                              cells.map((v) => (
                                <span key={v} className="block">
                                  {v}
                                </span>
                              ))
                            ) : (
                              <span className="text-ink-muted">{t.notOffered}</span>
                            )}
                          </td>
                        );
                      })}
                      <td className="px-5 py-4 text-ink-muted">
                        {credits(c.creditWeightCenti)} {basisText(b, c.basis)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <OfflinePricesNote />
        )}
        <p className="mt-3 text-caption text-ink-muted">{t.listNote}</p>
      </section>

      <Section
        id="turnaround"
        eyebrow={t.turnaroundEyebrow}
        title={t.turnaroundTitle}
        intro={<p>{t.turnaroundIntro}</p>}
      >
        <TierCards tiers={tiers} />
      </Section>

      <section
        id="plans"
        aria-labelledby="plans-title"
        className="mx-auto max-w-6xl scroll-mt-6 px-6 py-14"
        {...track('pricing_view', { placement: 'pricing_plans' })}
      >
        <p className="text-label font-semibold tracking-[0.08em] text-forest-700 uppercase">
          {t.plansEyebrow}
        </p>
        <h2 id="plans-title" className="mt-2 font-heading text-[28px] font-bold md:text-[36px]">
          {t.plansTitle}
        </h2>
        <p className="mt-3 max-w-2xl text-body text-ink-muted">{t.plansBody}</p>
        <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {data.plans.map((p) => {
            const dark = p.code === popular;
            const prices = MARKET_CURRENCIES.map((cur) =>
              p.prices[cur] !== undefined ? formatMoney(p.prices[cur]!, cur) : null,
            ).filter((v): v is string => !!v);
            return (
              <li
                key={p.code}
                className={`flex flex-col gap-2 rounded-card-lg p-6 shadow-card ${dark ? 'bg-dark-card text-on-dark' : 'border border-border bg-surface-raised'}`}
              >
                <h3 className="font-heading text-h-3 font-semibold">{p.name.split(' / ')[0]}</h3>
                <p className={`text-caption ${dark ? 'text-on-dark' : 'text-ink-muted'}`}>
                  {(t.audience as Record<string, string>)[p.code] ?? ''}
                </p>
                <p className="mt-1">
                  <span
                    className={`font-heading text-h-2 font-bold ${dark ? 'text-lime-300' : 'text-forest-700'}`}
                  >
                    {credits(p.monthlyCreditsCenti)}
                  </span>
                  <span className="ms-1.5 text-caption">{t.creditsAMonth}</span>
                </p>
                <p className="text-small font-semibold">
                  {prices.join(' · ')} / {per(p.period)}
                </p>
                {p.highlights.length ? (
                  <ul
                    className={`mt-1 list-disc ps-4 text-caption ${dark ? 'text-on-dark' : 'text-ink-muted'}`}
                  >
                    {p.highlights.map((h) => (
                      <li key={h}>{h}</li>
                    ))}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ul>
        {!data.plansLive ? (
          <p className="mt-3 text-caption text-ink-muted" data-testid="plans-indicative">
            {t.plansIndicative}
          </p>
        ) : null}
      </section>

      <section aria-labelledby="pricing-faq" className="mx-auto max-w-3xl px-6 pb-14">
        <h2 id="pricing-faq" className="font-heading text-[26px] font-bold">
          {t.faqTitle}
        </h2>
        <div className="mt-5">
          <FaqList items={paymentFaq} source="pricing" />
        </div>
      </section>

      <CtaBand placement="pricing" />
    </>
  );
}
