import { planPeriodMonths } from '@dd/shared';
import { CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import { ServiceGrid } from './blocks';
import { CtaBand } from './cta-band';
import { CtaLink, START_HREF } from './cta';
import { FaqList, type FaqItem } from './faq-list';
import { PageHero } from './page-hero';
import { Rich } from './rich-template';
import { Section } from './section';
import type { ServiceContent } from '@/content/services';
import type { MarketingData } from '@/lib/marketing/catalog';
import { formatMoney, MARKET_CURRENCIES } from '@/lib/marketing/catalog';
import { fmt } from '@/lib/i18n/format';
import { getI18n } from '@/lib/i18n/server';

/** Shared layout for the audience landing pages (/for-dental-labs, /for-clinics). */
export async function AudiencePage({
  slug,
  path,
  label,
  eyebrow,
  title,
  lead,
  reasons,
  fit,
  services,
  planCodes,
  data,
  faqs,
}: {
  slug: string;
  path: string;
  label: string;
  eyebrow: string;
  title: string;
  lead: string;
  reasons: { h: string; b: string }[];
  fit: string[];
  services: ServiceContent[];
  planCodes: string[];
  data: MarketingData;
  faqs: FaqItem[];
}) {
  const plans = data.plans.filter((p) => planCodes.includes(p.code));
  const { m } = await getI18n();
  const t = m.site.audience;
  const period = m.marketing.pricing.period;
  const per = (code: string) => {
    const months = planPeriodMonths(code);
    return months === 12
      ? period.year
      : months === 1
        ? period.month
        : fmt(period.months, { months });
  };
  return (
    <>
      <PageHero
        trail={[{ name: label, path }]}
        eyebrow={eyebrow}
        title={title}
        lead={<p>{lead}</p>}
      >
        <CtaLink href={START_HREF} cta={`${slug}_hero_start`} arrow>
          {m.common.cta.sendCase}
        </CtaLink>
        <CtaLink href="/pricing" cta={`${slug}_hero_pricing`} variant="ghostDark">
          {m.common.cta.seePricing}
        </CtaLink>
      </PageHero>

      <Section id="why" title={t.whyTitle}>
        <ul className="grid gap-5 md:grid-cols-3">
          {reasons.map((r) => (
            <li
              key={r.h}
              className="rounded-card-lg border border-border bg-surface-raised p-6 shadow-card-soft"
            >
              <h3 className="font-heading text-h-3 font-semibold">{r.h}</h3>
              <p className="mt-2 text-small text-ink-muted">{r.b}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="fit" title={t.fitTitle}>
        <ul className="flex max-w-3xl flex-col gap-2 text-body">
          {fit.map((f) => (
            <li key={f} className="flex gap-2">
              <CheckCircle2 className="mt-1 size-4 shrink-0 text-forest-700" aria-hidden />
              <span>{f}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="services" title={t.designTypes}>
        <ServiceGrid services={services} data={data} />
      </Section>

      {plans.length ? (
        <Section
          id="plans"
          title={t.plansTitle}
          intro={
            <p>
              <Rich
                text={t.plansIntro}
                slots={{ link: <Link href="/pricing#plans">{t.compareAll}</Link> }}
              />
            </p>
          }
        >
          <ul className="grid gap-5 md:grid-cols-2">
            {plans.map((p) => (
              <li
                key={p.code}
                className="rounded-card-lg bg-dark-card p-6 text-on-dark shadow-card"
              >
                <h3 className="font-heading text-h-3 font-semibold">{p.name.split(' / ')[0]}</h3>
                <p className="mt-1 text-small">
                  {fmt(t.creditsAMonth, { credits: Math.round(p.monthlyCreditsCenti / 100) })} ·{' '}
                  {MARKET_CURRENCIES.filter((c) => p.prices[c] !== undefined)
                    .map((c) => formatMoney(p.prices[c]!, c))
                    .join(' · ')}{' '}
                  / {per(p.period)}
                </p>
                <ul className="mt-2 list-disc ps-4 text-caption">
                  {p.highlights.map((h) => (
                    <li key={h}>{h}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <section aria-labelledby={`${slug}-faq`} className="mx-auto max-w-3xl px-6 pb-14">
        <h2 id={`${slug}-faq`} className="font-heading text-[26px] font-bold">
          {t.questions}
        </h2>
        <div className="mt-5">
          <FaqList items={faqs} source={slug} />
        </div>
      </section>

      <CtaBand placement={slug} />
    </>
  );
}
