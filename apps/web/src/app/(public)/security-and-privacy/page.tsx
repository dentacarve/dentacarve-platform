import type { Metadata } from 'next';
import Link from 'next/link';
import { CtaBand } from '@/components/marketing/cta-band';
import { PageHero } from '@/components/marketing/page-hero';
import { Rich } from '@/components/marketing/rich-template';
import { Section } from '@/components/marketing/section';
import { track } from '@/components/marketing/track';
import { fmt } from '@/lib/i18n/format';
import { getI18n } from '@/lib/i18n/server';
import { localizedMetadata } from '@/lib/seo/localized';
import { PAGES } from '@/lib/seo/pages';
import { SITE } from '@/lib/site';

export async function generateMetadata(): Promise<Metadata> {
  return localizedMetadata('security');
}

/**
 * Every statement here maps to a control described in docs/SECURITY.md or
 * docs/COMPLIANCE.md. No certifications or compliance badges: we hold none.
 * Retention figures are the configurable defaults, worded as such. The text
 * lives in site.security (every language).
 */
export default async function SecurityPage() {
  const { m } = await getI18n();
  const t = m.site.security;
  return (
    <>
      <PageHero
        trail={[{ name: m.common.nav.security, path: PAGES.security.path }]}
        eyebrow={t.eyebrow}
        title={t.title}
        lead={<p>{fmt(t.lead, { brand: SITE.name })}</p>}
      />

      <Section id="controls" title={t.controlsTitle}>
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {t.controls.map((c) => (
            <li
              key={c.h}
              className="rounded-card-lg border border-border bg-surface-raised p-6 shadow-card-soft"
            >
              <h3 className="font-heading text-h-3 font-semibold">{c.h}</h3>
              <p className="mt-2 text-small text-ink-muted">{c.b}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="retention" title={t.retentionTitle}>
        <p className="max-w-3xl text-body text-ink-muted">
          <Rich
            text={t.retentionBody}
            slots={{ link: <Link href="/privacy">{t.privacyPolicy}</Link> }}
          />
        </p>
      </Section>

      <Section id="rights" title={t.rightsTitle}>
        <ul className="flex max-w-3xl list-disc flex-col gap-2 ps-5 text-body text-ink-muted">
          <li>{t.rightsControl}</li>
          <li>
            <Rich
              text={t.rightsExport}
              slots={{ link: <Link href="/delete-account">{t.deletionPage}</Link> }}
            />
          </li>
          <li>{t.rightsLaw}</li>
        </ul>
      </Section>

      <Section id="not-yet" title={t.notYetTitle}>
        <ul className="flex max-w-3xl list-disc flex-col gap-2 ps-5 text-body text-ink-muted">
          {t.notYet.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
        <p className="mt-6 text-body">
          {t.question}{' '}
          <a
            href={`mailto:${SITE.privacyEmail}`}
            dir="ltr"
            {...track('contact_click', { channel: 'email', placement: 'security' })}
          >
            {SITE.privacyEmail}
          </a>
        </p>
      </Section>

      <CtaBand placement="security" />
    </>
  );
}
