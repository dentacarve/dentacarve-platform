import { ArrowLeft, ArrowRight, CheckCircle2, Lightbulb, Monitor, Smartphone } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHero } from '@/components/marketing/page-hero';
import { ALL_ARTICLE_IDS, articleById, articlesIn, helpFor, isAudience } from '@/content/help';
import { fill, HELP_CHROME } from '@/content/help/chrome';
import { videoFor } from '@/content/help/media';
import { getI18n } from '@/lib/i18n/server';
import { localizedBuildMetadata } from '@/lib/seo/localized';

export const dynamicParams = false;
export function generateStaticParams() {
  return ALL_ARTICLE_IDS;
}

type Params = { params: Promise<{ audience: string; id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const [{ audience, id }, { locale }] = await Promise.all([params, getI18n()]);
  const a = articleById(helpFor(locale), id);
  if (!a || a.audience !== audience) return {};
  return localizedBuildMetadata({
    path: `/help/${audience}/${id}`,
    title: a.title,
    description: a.summary,
    type: 'article',
  });
}

export default async function HelpArticlePage({ params }: Params) {
  const [{ audience, id }, { m, locale }] = await Promise.all([params, getI18n()]);
  if (!isAudience(audience)) notFound();
  const v = helpFor(locale);
  const a = articleById(v, id);
  if (!a || a.audience !== audience) notFound();
  const c = HELP_CHROME[locale];
  const video = a.video ? videoFor(locale, a.id) : null;
  const siblings = articlesIn(v, audience, a.section);
  const i = siblings.findIndex((x) => x.id === a.id);
  const prev = siblings[i - 1];
  const next = siblings[i + 1];
  const section = v.sections.find((s) => s.audience === audience && s.id === a.section);

  return (
    <>
      <PageHero
        trail={[
          { name: m.common.nav.help, path: '/help' },
          { name: v.ui.audience[audience].title, path: `/help/${audience}` },
          { name: a.title, path: `/help/${audience}/${a.id}` },
        ]}
        eyebrow={`${section?.title ?? ''} · ${v.ui.platform[a.platform]}`}
        title={a.title}
        lead={<p>{a.summary}</p>}
      />
      <div className="mx-auto grid max-w-6xl gap-10 px-6 py-12 lg:grid-cols-[1fr_260px]">
        <article className="flex min-w-0 max-w-3xl flex-col gap-8 text-body text-ink">
          {v.english.has(audience) ? (
            <p
              role="note"
              className="rounded-card border border-border bg-surface-raised px-4 py-3 text-small text-ink-muted"
            >
              {c.englishGuide}
            </p>
          ) : null}

          {a.video ? (
            <section aria-label={v.ui.watch} className="flex flex-col gap-2">
              {video ? (
                <>
                  {/* Captions are burned in; the voice reads the same steps listed below. */}
                  <video
                    controls
                    preload="metadata"
                    playsInline
                    src={video.src}
                    poster={video.poster}
                    className="aspect-video w-full rounded-card border border-border bg-forest-900"
                    lang={video.lang}
                  />
                  {video.lang !== locale ? (
                    <p className="text-caption text-ink-muted">{c.englishVideo}</p>
                  ) : null}
                </>
              ) : (
                <p className="rounded-card border border-dashed border-border px-4 py-3 text-small text-ink-muted">
                  {c.noVideo}
                </p>
              )}
            </section>
          ) : null}

          {a.needs?.length ? (
            <section className="rounded-card border-s-4 border-lime-400 bg-lime-200/50 px-5 py-4">
              <h2 className="font-heading text-h-3 font-semibold">{v.ui.needs}</h2>
              <ul className="mt-2 flex list-disc flex-col gap-1 ps-5 text-small">
                {a.needs.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </section>
          ) : null}

          <section>
            <h2 className="font-heading text-[26px] font-bold">{v.ui.steps}</h2>
            <ol className="mt-4 flex flex-col gap-4">
              {a.steps.map((s, n) => (
                <li key={s.id} className="flex gap-4">
                  <span
                    aria-hidden
                    className="flex size-9 shrink-0 items-center justify-center rounded-full bg-forest-800 font-semibold text-lime-300"
                  >
                    {n + 1}
                  </span>
                  <div className="flex flex-col gap-1 pt-1.5">
                    <span className="sr-only">
                      {fill(v.ui.stepOf, { n: n + 1, total: a.steps.length })}
                    </span>
                    <p className="font-medium">{s.say}</p>
                    {s.more ? <p className="text-small text-ink-muted">{s.more}</p> : null}
                  </div>
                </li>
              ))}
            </ol>
          </section>

          {a.tips?.length ? (
            <section className="rounded-card border border-border bg-surface-raised px-5 py-4">
              <h2 className="flex items-center gap-2 font-heading text-h-3 font-semibold">
                <Lightbulb aria-hidden className="size-5 text-emerald-600" />
                {v.ui.tips}
              </h2>
              <ul className="mt-3 flex flex-col gap-2 text-small">
                {a.tips.map((t) => (
                  <li key={t} className="flex gap-2">
                    <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <nav className="flex flex-wrap justify-between gap-3 border-t border-border pt-6 text-small font-semibold">
            {prev ? (
              <Link
                href={`/help/${audience}/${prev.id}`}
                className="inline-flex items-center gap-2"
              >
                <ArrowLeft aria-hidden className="size-4 rtl:rotate-180" />
                {c.prev}: {prev.title}
              </Link>
            ) : (
              <span />
            )}
            {next ? (
              <Link
                href={`/help/${audience}/${next.id}`}
                className="inline-flex items-center gap-2"
              >
                {c.next}: {next.title}
                <ArrowRight aria-hidden className="size-4 rtl:rotate-180" />
              </Link>
            ) : null}
          </nav>
          <p className="text-small text-ink-muted">{c.stuck}</p>
        </article>

        <aside className="text-small lg:sticky lg:top-6 lg:self-start">
          <nav aria-label={c.inThisSection}>
            <h2 className="text-label font-semibold tracking-[0.08em] text-forest-700 uppercase">
              {section?.title ?? c.inThisSection}
            </h2>
            <ul className="mt-3 flex flex-col gap-2">
              {siblings.map((s) => (
                <li key={s.id} className="flex items-start gap-2">
                  {s.platform === 'app' ? (
                    <Smartphone aria-hidden className="mt-0.5 size-4 shrink-0 text-ink-muted" />
                  ) : (
                    <Monitor aria-hidden className="mt-0.5 size-4 shrink-0 text-ink-muted" />
                  )}
                  {s.id === a.id ? (
                    <span aria-current="page" className="font-semibold text-ink">
                      {s.title}
                    </span>
                  ) : (
                    <Link href={`/help/${audience}/${s.id}`}>{s.title}</Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        </aside>
      </div>
    </>
  );
}
