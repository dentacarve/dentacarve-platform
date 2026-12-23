import type { Metadata } from 'next';
import { GuideCards } from '@/components/marketing/blocks';
import { CtaBand } from '@/components/marketing/cta-band';
import { PageHero } from '@/components/marketing/page-hero';
import { Section } from '@/components/marketing/section';
import { guidesFor } from '@/content/guides/i18n';
import { getI18n } from '@/lib/i18n/server';
import { localizedMetadata } from '@/lib/seo/localized';
import { PAGES } from '@/lib/seo/pages';

export async function generateMetadata(): Promise<Metadata> {
  return localizedMetadata('guides');
}

export default async function GuidesPage() {
  const { m, locale } = await getI18n();
  const t = m.site.guides;
  return (
    <>
      <PageHero
        trail={[{ name: m.common.nav.guides, path: PAGES.guides.path }]}
        eyebrow={t.eyebrow}
        title={t.title}
        lead={<p>{t.lead}</p>}
      />
      <Section id="all-guides" title={t.allTitle}>
        <GuideCards guides={guidesFor(locale)} />
      </Section>
      <CtaBand placement="guides" />
    </>
  );
}
