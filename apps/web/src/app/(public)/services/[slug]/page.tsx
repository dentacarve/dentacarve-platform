import { CheckCircle2 } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { basisText, tierHoursText, tierName } from '@/components/marketing/blocks';
import { CtaBand } from '@/components/marketing/cta-band';
import { CtaLink, START_HREF } from '@/components/marketing/cta';
import { FaqList } from '@/components/marketing/faq-list';
import { JsonLd } from '@/components/marketing/json-ld';
import { PageHero } from '@/components/marketing/page-hero';
import { Section } from '@/components/marketing/section';
import { track } from '@/components/marketing/track';
import { guideBySlugIn } from '@/content/guides/i18n';
import { SERVICES, serviceBySlugIn } from '@/content/services';
import { fmt } from '@/lib/i18n/format';
import { getI18n } from '@/lib/i18n/server';
import {
  formatMoney,
  getMarketingData,
  isOffered,
  MARKET_CURRENCIES,
  offeredServices,
  serviceCaseTypes,
  servicePrices,
} from '@/lib/marketing/catalog';
import { faqJsonLd, serviceJsonLd } from '@/lib/seo/jsonld';
import { localizedBuildMetadata } from '@/lib/seo/localized';
import { PAGES } from '@/lib/seo/pages';

export const revalidate = 300;
export const dynamicParams = false;

export function generateStaticParams() {
  return SERVICES.map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const [{ slug }, { locale }] = await Promise.all([params, getI18n()]);
  const service = serviceBySlugIn(locale, slug);
  if (!service) return {};
  return localizedBuildMetadata({
    path: `/services/${service.slug}`,
    title: service.title,
    description: service.description,
    ownOgImage: true,
  });
}

export default async function ServicePage({ params }: { params: Promise<{ slug: string }> }) {
  const [{ slug }, data, { m, locale }] = await Promise.all([
    params,
    getMarketingData(),
    getI18n(),
  ]);
  const service = serviceBySlugIn(locale, slug);
  if (!service || !isOffered(data, service)) notFound();
  const t = m.site.serviceDetail;
  const b = m.marketing.blocks;

  const types = serviceCaseTypes(data, service);
  const tiers = data.tiers;
  const related = offeredServices(data, locale)
    .filter((s) => s.slug !== service.slug)
    .slice(0, 3);
  const guides = service.guides.map((g) => guideBySlugIn(locale, g)).filter((g) => !!g);

  return (
    <>
      <JsonLd data={serviceJsonLd(service, servicePrices(data, service))} />
      <JsonLd data={faqJsonLd(service.faqs)} />
      <PageHero
        trail={[
          { name: m.common.nav.services, path: PAGES.services.path },
          { name: service.shortName, path: `/services/${service.slug}` },
        ]}
        eyebrow={t.eyebrow}
        title={service.name}
        lead={<p>{service.intro}</p>}
      >
        <CtaLink href={START_HREF} cta={`service_${service.slug}_start`} arrow>
          {m.common.cta.sendCase}
        </CtaLink>
        <CtaLink href="/pricing" cta={`service_${service.slug}_pricing`} variant="ghostDark">
          {t.allPrices}
        </CtaLink>
      </PageHero>

      <Section id="scope" title={t.scopeTitle}>
        <div className="grid gap-8 md:grid-cols-3">
          {[
            { h: t.included, items: service.scope },
            { h: t.whatToSend, items: service.inputs },
            { h: t.whatYouGet, items: service.outputs },
          ].map((col) => (
            <div
              key={col.h}
              className="rounded-card-lg border border-border bg-surface-raised p-6 shadow-card-soft"
            >
              <h3 className="font-heading text-h-3 font-semibold">{col.h}</h3>
              <ul className="mt-3 flex flex-col gap-2 text-small text-ink-muted">
                {col.items.map((i) => (
                  <li key={i} className="flex gap-2">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-forest-700" aria-hidden />
                    <span>{i}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Section>

      <section
        id="price"
        aria-labelledby="price-title"
        className="mx-auto max-w-6xl scroll-mt-6 px-6 py-6"
        {...track('pricing_view', { placement: `service_${service.slug}` })}
      >
        <h2 id="price-title" className="font-heading text-[28px] font-bold md:text-[32px]">
          {t.priceTitle}
        </h2>
        {types.length ? (
          <div className="mt-6 overflow-x-auto rounded-card-lg border border-border bg-surface-raised shadow-card-soft">
            <table className="w-full min-w-[560px] text-start text-small">
              <caption className="sr-only">{t.tableCaption}</caption>
              <thead className="bg-forest-950 text-on-dark">
                <tr>
                  <th scope="col" className="px-5 py-3 text-start font-semibold">
                    {t.design}
                  </th>
                  {tiers.map((tier) => (
                    <th key={tier.code} scope="col" className="px-5 py-3 text-start font-semibold">
                      {tierName(b, tier)} ({tierHoursText(b, tier)})
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {types.map((c) => (
                  <tr key={c.code} className="border-t border-border">
                    <th scope="row" className="px-5 py-4 text-start font-semibold text-ink">
                      {c.name}
                      <span className="block text-caption font-normal text-ink-muted">
                        {c.units > 1 ? fmt(t.unitsMin, { units: c.units }) : basisText(b, c.basis)}
                      </span>
                    </th>
                    {tiers.map((tier) => {
                      const cells = MARKET_CURRENCIES.map((cur) => {
                        const p = c.byCurrency[cur].find((x) => x.tierCode === tier.code);
                        return p ? formatMoney(p.totalMinor, cur) : null;
                      }).filter(Boolean);
                      return (
                        <td key={tier.code} className="px-5 py-4 text-ink">
                          {cells.length ? (
                            cells.map((v) => (
                              <span key={v} className="block" dir="ltr">
                                {v}
                              </span>
                            ))
                          ) : (
                            <span className="text-ink-muted">{t.notOffered}</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-4 text-body text-ink-muted">{t.offline}</p>
        )}
        <p className="mt-3 text-caption text-ink-muted">
          {t.listNote} <Link href="/pricing">{t.plansLink}</Link>.
        </p>
      </section>

      <Section id="notes" title={t.notesTitle}>
        <ul className="flex max-w-3xl list-disc flex-col gap-2 ps-5 text-body text-ink-muted">
          {service.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </Section>

      {service.faqs.length ? (
        <section aria-labelledby="service-faq" className="mx-auto max-w-3xl px-6 py-8">
          <h2 id="service-faq" className="font-heading text-[26px] font-bold">
            {fmt(t.faqTitle, {
              service: locale === 'en' ? service.shortName.toLowerCase() : service.shortName,
            })}
          </h2>
          <div className="mt-5">
            <FaqList items={service.faqs} source={`service_${service.slug}`} />
          </div>
        </section>
      ) : null}

      <Section id="related" title={t.relatedTitle}>
        <div className="grid gap-8 md:grid-cols-2">
          <div>
            <h3 className="font-heading text-h-3 font-semibold">{t.guides}</h3>
            <ul className="mt-3 flex flex-col gap-2 text-body">
              {guides.map((g) => (
                <li key={g.slug}>
                  <Link href={`/guides/${g.slug}`}>{g.title}</Link>
                </li>
              ))}
              <li>
                <Link href="/scanners-and-file-formats">{t.scanners}</Link>
              </li>
            </ul>
          </div>
          <div>
            <h3 className="font-heading text-h-3 font-semibold">{t.otherServices}</h3>
            <ul className="mt-3 flex flex-col gap-2 text-body">
              {related.map((s) => (
                <li key={s.slug}>
                  <Link href={`/services/${s.slug}`}>{s.name}</Link>
                </li>
              ))}
              <li>
                <Link href="/services">{t.allServices}</Link>
              </li>
            </ul>
          </div>
        </div>
      </Section>

      <CtaBand placement={`service_${service.slug}`} />
    </>
  );
}
