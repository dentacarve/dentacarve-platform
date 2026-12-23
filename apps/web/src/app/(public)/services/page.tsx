import type { Metadata } from 'next';
import Link from 'next/link';
import { OfflinePricesNote, ServiceGrid } from '@/components/marketing/blocks';
import { CtaBand } from '@/components/marketing/cta-band';
import { CtaLink, START_HREF } from '@/components/marketing/cta';
import { PageHero } from '@/components/marketing/page-hero';
import { Rich } from '@/components/marketing/rich-template';
import { Section } from '@/components/marketing/section';
import { getI18n } from '@/lib/i18n/server';
import { getMarketingData, offeredServices } from '@/lib/marketing/catalog';
import { localizedMetadata } from '@/lib/seo/localized';
import { PAGES } from '@/lib/seo/pages';

export async function generateMetadata(): Promise<Metadata> {
  return localizedMetadata('services');
}
export const revalidate = 300;

export default async function ServicesPage() {
  const [data, { m, locale }] = await Promise.all([getMarketingData(), getI18n()]);
  const services = offeredServices(data, locale);
  const t = m.site.services;
  return (
    <>
      <PageHero
        trail={[{ name: m.common.nav.services, path: PAGES.services.path }]}
        eyebrow={t.eyebrow}
        title={t.title}
        lead={<p>{t.lead}</p>}
      >
        <CtaLink href={START_HREF} cta="services_hero_start" arrow>
          {m.common.cta.sendCase}
        </CtaLink>
        <CtaLink href="/pricing" cta="services_hero_pricing" variant="ghostDark">
          {t.seeAllPrices}
        </CtaLink>
      </PageHero>

      <Section
        id="all-services"
        title={t.chooseTitle}
        intro={
          <p>
            <Rich
              text={t.chooseIntro}
              slots={{
                link: <Link href="/guides/export-stl-from-intraoral-scanner">{t.stlGuide}</Link>,
              }}
            />
          </p>
        }
      >
        <ServiceGrid services={services} data={data} />
        {!data.live ? <OfflinePricesNote /> : null}
      </Section>

      <Section id="not-included" title={t.notTitle}>
        <ul className="grid list-disc gap-2 ps-5 text-body text-ink-muted md:grid-cols-2">
          {t.notItems.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      </Section>

      <CtaBand placement="services" />
    </>
  );
}
