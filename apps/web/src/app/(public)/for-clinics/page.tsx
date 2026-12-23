import type { Metadata } from 'next';
import { AudiencePage } from '@/components/marketing/audience-page';
import { getI18n } from '@/lib/i18n/server';
import { getMarketingData, offeredServices } from '@/lib/marketing/catalog';
import { localizedMetadata } from '@/lib/seo/localized';
import { PAGES } from '@/lib/seo/pages';

export async function generateMetadata(): Promise<Metadata> {
  return localizedMetadata('clinics');
}
export const revalidate = 300;

const CLINIC_FIRST = [
  'crown-and-bridge-design',
  'night-guard-and-splint-design',
  'inlay-onlay-and-veneer-design',
  'implant-crown-and-custom-abutment-design',
];

export default async function ForClinicsPage() {
  const [data, { m, locale }] = await Promise.all([getMarketingData(), getI18n()]);
  const services = offeredServices(data, locale).filter((s) => CLINIC_FIRST.includes(s.slug));
  const t = m.site.clinics;
  return (
    <AudiencePage
      slug="clinics"
      path={PAGES.clinics.path}
      label={m.common.nav.forClinics}
      eyebrow={t.eyebrow}
      title={t.title}
      lead={t.lead}
      reasons={t.reasons}
      fit={t.fit}
      services={services}
      planCodes={['CLINIC_STARTER', 'CLINIC_PRO']}
      data={data}
      faqs={t.faqs}
    />
  );
}
