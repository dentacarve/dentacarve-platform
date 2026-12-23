import { CheckCircle2 } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  GuideCards,
  OfflinePricesNote,
  ServiceGrid,
  StepList,
  TierCards,
  tierHoursText,
  tierName,
} from '@/components/marketing/blocks';
import { CtaBand } from '@/components/marketing/cta-band';
import { CtaLink, START_HREF } from '@/components/marketing/cta';
import { FaqList } from '@/components/marketing/faq-list';
import { JsonLd } from '@/components/marketing/json-ld';
import { Section } from '@/components/marketing/section';
import { ToothIcon } from '@/components/shell/icons';
import { faqGroupsFor } from '@/content/faq';
import { guidesFor } from '@/content/guides/i18n';
import { fmt } from '@/lib/i18n/format';
import { getI18n } from '@/lib/i18n/server';
import { getMarketingData, offeredServices } from '@/lib/marketing/catalog';
import { organizationJsonLd, websiteJsonLd } from '@/lib/seo/jsonld';
import { localizedMetadata } from '@/lib/seo/localized';

export async function generateMetadata(): Promise<Metadata> {
  return localizedMetadata('home');
}
/** Live prices and tiers from the public API, refreshed every 5 minutes. */
export const revalidate = 300;

export default async function Home() {
  const [data, { m, locale }] = await Promise.all([getMarketingData(), getI18n()]);
  const services = offeredServices(data, locale);
  const rush = data.tiers.find((t) => t.code === 'RUSH');
  const h = m.marketing.home;
  const b = m.marketing.blocks;

  return (
    <>
      <JsonLd data={organizationJsonLd()} />
      <JsonLd data={websiteJsonLd()} />

      <section className="relative overflow-hidden bg-hero text-on-dark">
        <div
          aria-hidden
          className="absolute -top-28 -end-24 size-[420px] rounded-full bg-emerald-500/40"
        />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-6 pt-10 pb-20 md:grid-cols-[1.2fr_1fr] md:pt-16 md:pb-24">
          <div>
            <p className="inline-block rounded-pill border border-on-dark/30 bg-forest-950/40 px-3.5 py-1 text-caption font-semibold">
              {fmt(h.eyebrow, { category: h.category })}
            </p>
            <h1 className="mt-5 font-heading text-[38px] leading-[1.05] font-bold tracking-tight md:text-[56px]">
              {h.title}
            </h1>
            <p className="mt-5 max-w-xl text-body text-on-dark md:text-[18px]">{h.lead}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <CtaLink href={START_HREF} cta="hero_start" arrow>
                {m.common.cta.sendCase}
              </CtaLink>
              <CtaLink href="/pricing" cta="hero_pricing" variant="ghostDark">
                {m.common.cta.seePricing}
              </CtaLink>
            </div>
            <ul className="mt-6 flex flex-col gap-1.5 text-small">
              {h.proof.map((p) => (
                <li key={p} className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-lime-300" aria-hidden /> {p}
                </li>
              ))}
            </ul>
          </div>
          <div className="relative mx-auto hidden h-[360px] w-[270px] md:block" aria-hidden>
            <div className="absolute inset-0 rounded-[140px] border-[6px] border-lime-200 bg-forest-800" />
            <div className="absolute inset-x-10 top-16 bottom-28 rounded-[100px] bg-forest-700/80" />
            <ToothIcon className="absolute top-20 left-1/2 size-40 -translate-x-1/2 fill-lime-200 text-forest-950" />
            {rush ? (
              <span className="absolute top-8 -start-16 flex items-center gap-2 rounded-pill bg-surface-raised px-3 py-2 text-caption font-semibold text-ink shadow-card">
                <span className="rounded-pill bg-lime-400 px-2 py-0.5 text-[11px]">
                  {tierName(b, rush)}
                </span>{' '}
                {fmt(h.backIn, { hours: tierHoursText(b, rush) })}
              </span>
            ) : null}
            <span className="absolute -end-10 bottom-12 rounded-card bg-surface-raised px-3.5 py-2.5 text-caption font-semibold text-ink shadow-card">
              {h.crownCard}
              <span className="mt-1 block rounded-pill bg-lime-200 px-2 py-0.5 text-center text-[11px] text-forest-800">
                {h.previewReady}
              </span>
            </span>
          </div>
        </div>
      </section>

      <Section
        id="services"
        eyebrow={h.servicesEyebrow}
        title={h.servicesTitle}
        intro={<p>{h.servicesIntro}</p>}
      >
        <ServiceGrid services={services} data={data} />
        {!data.live ? <OfflinePricesNote /> : null}
      </Section>

      <Section id="how" eyebrow={h.howEyebrow} title={h.howTitle}>
        <StepList steps={m.marketing.steps} />
        <p className="mt-6 text-small">
          <Link href="/how-it-works">{h.howMore}</Link>
        </p>
      </Section>

      <section className="bg-forest-950 text-on-dark" aria-labelledby="turnaround-title">
        <div className="mx-auto max-w-6xl px-6 py-14 md:py-16">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="text-label font-semibold tracking-[0.08em] text-lime-300 uppercase">
                {h.turnaroundEyebrow}
              </p>
              <h2
                id="turnaround-title"
                className="mt-2 max-w-xl font-heading text-[28px] leading-tight font-bold md:text-[36px]"
              >
                {h.turnaroundTitle}
              </h2>
            </div>
            <p className="max-w-sm text-small text-on-dark">{h.turnaroundBody}</p>
          </div>
          <div className="mt-8">
            <TierCards tiers={data.tiers} dark />
          </div>
          <p className="mt-6 text-small">
            <Link href="/pricing" className="text-lime-300 hover:text-lime-200">
              {h.tierPrices}
            </Link>
          </p>
        </div>
      </section>

      <Section id="who" eyebrow={h.whoEyebrow} title={h.whoTitle}>
        <ul className="grid gap-5 md:grid-cols-2">
          {[
            {
              href: '/for-dental-labs',
              title: h.labsTitle,
              body: h.labsBody,
            },
            {
              href: '/for-clinics',
              title: h.clinicsTitle,
              body: h.clinicsBody,
            },
          ].map((a) => (
            <li key={a.href}>
              <Link
                href={a.href}
                className="flex h-full flex-col gap-2 rounded-card-lg border border-border bg-surface-raised p-7 text-ink no-underline shadow-card-soft hover:border-forest-700 hover:text-ink"
              >
                <h3 className="font-heading text-h-2 font-bold">{a.title}</h3>
                <p className="text-small text-ink-muted">{a.body}</p>
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="guides" eyebrow={h.guidesEyebrow} title={h.guidesTitle}>
        <GuideCards guides={guidesFor(locale).slice(0, 3)} />
      </Section>

      <section
        id="faq"
        aria-labelledby="faq-title"
        className="mx-auto max-w-3xl scroll-mt-6 px-6 pb-16"
      >
        <h2 id="faq-title" className="font-heading text-[28px] font-bold md:text-[32px]">
          {h.questions}
        </h2>
        <div className="mt-6">
          <FaqList
            items={faqGroupsFor(m.marketing)
              .flatMap((g) => g.items)
              .slice(0, 5)}
            source="home"
          />
        </div>
        <p className="mt-4 text-small">
          <Link href="/faq">{h.allQuestions}</Link>
        </p>
      </section>

      <CtaBand placement="home_footer" />
    </>
  );
}
