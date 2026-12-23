import type { Metadata } from 'next';
import Link from 'next/link';
import { StepList } from '@/components/marketing/blocks';
import { CtaBand } from '@/components/marketing/cta-band';
import { CtaLink, START_HREF } from '@/components/marketing/cta';
import { JsonLd } from '@/components/marketing/json-ld';
import { PageHero } from '@/components/marketing/page-hero';
import { Section } from '@/components/marketing/section';
import { getI18n } from '@/lib/i18n/server';
import { howToJsonLd } from '@/lib/seo/jsonld';
import { localizedMetadata } from '@/lib/seo/localized';
import { PAGES } from '@/lib/seo/pages';

export async function generateMetadata(): Promise<Metadata> {
  return localizedMetadata('howItWorks');
}

export default async function HowItWorksPage() {
  const { m } = await getI18n();
  const t = m.marketing.howItWorks;
  const steps = m.marketing.steps;
  return (
    <>
      <JsonLd
        data={howToJsonLd(
          t.howToName,
          m.marketing.meta.howItWorks.description,
          steps.map((s) => ({ id: s.id, name: s.name, text: s.text })),
        )}
      />
      <PageHero
        trail={[{ name: m.common.nav.howItWorks, path: PAGES.howItWorks.path }]}
        eyebrow={t.eyebrow}
        title={t.title}
        lead={<p>{t.lead}</p>}
      >
        <CtaLink href={START_HREF} cta="how_hero_start" arrow>
          {m.common.cta.sendCase}
        </CtaLink>
      </PageHero>

      <Section id="steps" title={t.stepsTitle}>
        <StepList steps={steps} />
      </Section>

      <Section
        id="preview"
        eyebrow={t.previewEyebrow}
        title={t.previewTitle}
        intro={<p>{t.previewIntro}</p>}
      >
        <ul className="grid gap-5 sm:grid-cols-2">
          {t.previewFacts.map((f) => (
            <li
              key={f.h}
              className="rounded-card-lg border border-border bg-surface-raised p-6 shadow-card-soft"
            >
              <h3 className="font-heading text-h-3 font-semibold">{f.h}</h3>
              <p className="mt-2 text-small text-ink-muted">{f.b}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="next" title={t.nextTitle}>
        <ul className="flex max-w-3xl list-disc flex-col gap-2 ps-5 text-body">
          <li>
            <Link href="/guides/export-stl-from-intraoral-scanner">{t.nextExport}</Link>
          </li>
          <li>
            <Link href="/guides/crown-and-bridge-design-prescription-checklist">
              {t.nextChecklist}
            </Link>
          </li>
          <li>
            <Link href="/scanners-and-file-formats">{t.nextScanners}</Link>
          </li>
          <li>
            <Link href="/pricing">{t.nextPricing}</Link>
          </li>
        </ul>
      </Section>

      <CtaBand placement="how_it_works" />
    </>
  );
}
