import type { Metadata } from 'next';
import { AudiencePage } from '@/components/marketing/audience-page';
import { getI18n } from '@/lib/i18n/server';
import { getMarketingData, offeredServices } from '@/lib/marketing/catalog';
import { localizedMetadata } from '@/lib/seo/localized';
import { PAGES } from '@/lib/seo/pages';

export async function generateMetadata(): Promise<Metadata> {
  return localizedMetadata('labs');
}
export const revalidate = 300;

export default async function ForLabsPage() {
  const [data, { m, locale }] = await Promise.all([getMarketingData(), getI18n()]);
  const t = m.site.labs;
  return (
    <AudiencePage
      slug="labs"
      path={PAGES.labs.path}
      label={m.common.nav.forDentalLabs}
      eyebrow={t.eyebrow}
      title={t.title}
      lead={t.lead}
      reasons={t.reasons}
      fit={t.fit}
      services={offeredServices(data, locale)}
      planCodes={['LAB_100', 'LAB_300']}
      data={data}
      faqs={t.faqs}
    />
  );
}
