import { FileDown, Monitor, PlayCircle, Smartphone } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHero } from '@/components/marketing/page-hero';
import { AUDIENCES, articlesIn, helpFor, isAudience, sectionsOf } from '@/content/help';
import { HELP_CHROME } from '@/content/help/chrome';
import { pdfFor } from '@/content/help/media';
import { getI18n } from '@/lib/i18n/server';
import { localizedBuildMetadata } from '@/lib/seo/localized';

export const dynamicParams = false;
export function generateStaticParams() {
  return AUDIENCES.map((audience) => ({ audience }));
}

type Params = { params: Promise<{ audience: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const [{ audience }, { locale }] = await Promise.all([params, getI18n()]);
  if (!isAudience(audience)) return {};
  const v = helpFor(locale);
  return localizedBuildMetadata({
    path: `/help/${audience}`,
    title: `${v.ui.audience[audience].title} · ${v.ui.centreTitle}`,
    description: v.ui.audience[audience].lead,
  });
}

export default async function HelpAudience({ params }: Params) {
  const [{ audience }, { m, locale }] = await Promise.all([params, getI18n()]);
  if (!isAudience(audience)) notFound();
  const v = helpFor(locale);
  const c = HELP_CHROME[locale];
  const pdf = pdfFor(locale, audience) ?? pdfFor('en', audience);

  return (
    <>
      <PageHero
        trail={[
          { name: m.common.nav.help, path: '/help' },
          { name: v.ui.audience[audience].title, path: `/help/${audience}` },
        ]}
        eyebrow={v.ui.centreTitle}
        title={v.ui.audience[audience].title}
        lead={<p>{v.ui.audience[audience].lead}</p>}
      >
        <Link
          href={pdf ?? `/help-print/${audience}?lang=${locale}`}
          className="inline-flex h-11 items-center gap-2 rounded-full bg-lime-400 px-5 text-small font-semibold text-ink hover:bg-lime-300"
        >
          <FileDown aria-hidden className="size-4" />
          {v.ui.printable}
        </Link>
      </PageHero>
      <div className="mx-auto grid max-w-6xl gap-10 px-6 py-12 lg:grid-cols-[220px_1fr]">
        <nav aria-label={c.contents} className="text-small lg:sticky lg:top-6 lg:self-start">
          <h2 className="text-label font-semibold tracking-[0.08em] text-forest-700 uppercase">
            {c.contents}
          </h2>
          <ul className="mt-3 flex flex-col gap-2">
            {sectionsOf(v, audience).map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`}>{s.title}</a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex min-w-0 flex-col gap-12">
          {v.english.has(audience) ? (
            <p
              role="note"
              className="rounded-card border border-border bg-surface-raised px-4 py-3 text-small text-ink-muted"
            >
              {c.englishGuide}
            </p>
          ) : null}
          {sectionsOf(v, audience).map((s) => (
            <section key={s.id} id={s.id} className="scroll-mt-6">
              <h2 className="font-heading text-[26px] font-bold text-ink">{s.title}</h2>
              <ul className="mt-5 grid gap-4 sm:grid-cols-2">
                {articlesIn(v, audience, s.id).map((a) => (
                  <li key={a.id}>
                    <Link
                      href={`/help/${audience}/${a.id}`}
                      className="flex h-full flex-col gap-2 rounded-card border border-border bg-surface-raised p-5 transition hover:border-emerald-500 hover:shadow-md"
                    >
                      <span className="flex flex-wrap items-center gap-2 text-caption font-semibold text-forest-700">
                        <span className="inline-flex items-center gap-1 rounded-full bg-lime-200/70 px-2.5 py-0.5">
                          {a.platform === 'app' ? (
                            <Smartphone aria-hidden className="size-3.5" />
                          ) : (
                            <Monitor aria-hidden className="size-3.5" />
                          )}
                          {v.ui.platform[a.platform]}
                        </span>
                        {a.video ? (
                          <span className="inline-flex items-center gap-1">
                            <PlayCircle aria-hidden className="size-3.5" />
                            {v.ui.watch}
                          </span>
                        ) : null}
                      </span>
                      <span className="font-semibold text-ink">{a.title}</span>
                      <span className="line-clamp-2 text-small text-ink-muted">{a.summary}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <p className="text-small text-ink-muted">{c.stuck}</p>
        </div>
      </div>
    </>
  );
}
