import type { Metadata } from 'next';
import Link from 'next/link';
import { CtaBand } from '@/components/marketing/cta-band';
import { PageHero } from '@/components/marketing/page-hero';
import { Rich } from '@/components/marketing/rich-template';
import { Section } from '@/components/marketing/section';
import { fmt } from '@/lib/i18n/format';
import { getI18n } from '@/lib/i18n/server';
import { localizedMetadata } from '@/lib/seo/localized';
import { PAGES } from '@/lib/seo/pages';
import { SITE } from '@/lib/site';

export async function generateMetadata(): Promise<Metadata> {
  return localizedMetadata('scanners');
}

/**
 * Accuracy rule (docs/INTEGRATIONS-AI.md): scanner-cloud connections for
 * 3Shape, Medit and iTero need partner agreements that are not in place, so
 * they are listed as "not yet". What works today is file upload and pasting a
 * share/download link. Update the table (site.scanners.rows in every
 * language) when a connector goes live.
 */
export default async function ScannersPage() {
  const { m } = await getI18n();
  const t = m.site.scanners;
  return (
    <>
      <PageHero
        trail={[{ name: m.common.nav.scanners, path: PAGES.scanners.path }]}
        eyebrow={t.eyebrow}
        title={t.title}
        lead={<p>{fmt(t.lead, { brand: SITE.name })}</p>}
      />

      <Section id="scanners" title={t.scannersTitle}>
        <div className="overflow-x-auto rounded-card-lg border border-border bg-surface-raised shadow-card-soft">
          <table className="w-full min-w-[640px] text-start text-small">
            <caption className="sr-only">{t.scannersCaption}</caption>
            <thead className="bg-forest-950 text-on-dark">
              <tr>
                <th scope="col" className="px-5 py-3 text-start font-semibold">
                  {t.colScanner}
                </th>
                <th scope="col" className="px-5 py-3 text-start font-semibold">
                  {t.colToday}
                </th>
                <th scope="col" className="px-5 py-3 text-start font-semibold">
                  {t.colDirect}
                </th>
              </tr>
            </thead>
            <tbody>
              {t.rows.map((s) => (
                <tr key={s.name} className="border-t border-border align-top">
                  <th scope="row" className="px-5 py-4 text-start font-semibold text-ink">
                    {s.name}
                  </th>
                  <td className="px-5 py-4">{s.today}</td>
                  <td className="px-5 py-4 text-ink-muted">{s.direct}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-caption text-ink-muted">{t.trademark}</p>
      </Section>

      <Section
        id="formats"
        title={t.formatsTitle}
        intro={
          <p>
            <Rich
              text={t.formatsIntro}
              slots={{
                link: <Link href="/guides/export-stl-from-intraoral-scanner">{t.exportGuide}</Link>,
              }}
            />
          </p>
        }
      >
        <div className="overflow-x-auto rounded-card-lg border border-border bg-surface-raised shadow-card-soft">
          <table className="w-full min-w-[640px] text-start text-small">
            <caption className="sr-only">{t.formatsCaption}</caption>
            <thead className="bg-forest-950 text-on-dark">
              <tr>
                <th scope="col" className="px-5 py-3 text-start font-semibold">
                  {t.colFormat}
                </th>
                <th scope="col" className="px-5 py-3 text-start font-semibold">
                  {t.colUse}
                </th>
                <th scope="col" className="px-5 py-3 text-start font-semibold">
                  {t.colNotes}
                </th>
              </tr>
            </thead>
            <tbody>
              {t.formats.map((r) => (
                <tr key={r.f} className="border-t border-border align-top">
                  <th scope="row" className="px-5 py-4 text-start font-semibold text-ink">
                    {r.f}
                  </th>
                  <td className="px-5 py-4">{r.use}</td>
                  <td className="px-5 py-4 text-ink-muted">{r.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section id="output" title={t.outputTitle}>
        <p className="max-w-3xl text-body text-ink-muted">
          <Rich
            text={t.outputBody}
            slots={{
              link: (
                <Link href="/guides/what-a-dental-cad-design-file-contains">{t.fileGuide}</Link>
              ),
            }}
          />
        </p>
      </Section>

      <CtaBand placement="scanners" />
    </>
  );
}
