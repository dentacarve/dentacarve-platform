import type { ReactNode } from 'react';
import { PageHero } from '@/components/marketing/page-hero';
import { fmt } from '@/lib/i18n/format';
import { getI18n } from '@/lib/i18n/server';

/**
 * Legal page body inside the public layout. Clearly marked DRAFT until counsel
 * supplies the final text. `englishBody`: the body is only available in
 * English; other languages show a note and render it left-to-right.
 */
export async function LegalPage({
  title,
  path,
  updated,
  children,
  draft = true,
  englishBody = false,
}: {
  title: string;
  path: string;
  /** ISO date (YYYY-MM-DD). */
  updated: string;
  children: ReactNode;
  draft?: boolean;
  englishBody?: boolean;
}) {
  const { m, locale } = await getI18n();
  const t = m.site.legal;
  const date = new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
    numberingSystem: 'latn',
  }).format(new Date(`${updated}T00:00:00Z`));
  const english = englishBody && locale !== 'en';
  return (
    <>
      <PageHero
        trail={[{ name: title, path }]}
        title={title}
        lead={<p className="text-small">{fmt(draft ? t.draftDated : t.updated, { date })}</p>}
      />
      <div className="mx-auto max-w-3xl px-6 py-12">
        {draft ? (
          <p
            role="note"
            className="mb-6 rounded-card border-2 border-dashed border-warning bg-warning-bg px-4 py-3 text-small font-semibold text-warning"
          >
            {t.draftNote}
          </p>
        ) : null}
        {english ? (
          <p
            role="note"
            className="mb-6 rounded-card border border-border bg-surface-raised px-4 py-3 text-small text-ink-muted"
          >
            {t.englishReference}
          </p>
        ) : null}
        <div
          lang={english ? 'en' : undefined}
          dir={english ? 'ltr' : undefined}
          className="flex flex-col gap-5 text-body text-ink [&_h2]:mt-4 [&_h2]:font-heading [&_h2]:text-h-3 [&_h2]:font-semibold"
        >
          {children}
        </div>
      </div>
    </>
  );
}
