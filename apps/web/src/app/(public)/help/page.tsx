import { ArrowRight, Monitor, PlayCircle, Smartphone } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { HelpSearch } from '@/components/help/help-search';
import { PageHero } from '@/components/marketing/page-hero';
import { AUDIENCES, helpFor } from '@/content/help';
import { fill, HELP_CHROME } from '@/content/help/chrome';
import { getI18n } from '@/lib/i18n/server';
import { localizedBuildMetadata } from '@/lib/seo/localized';
import { SITE } from '@/lib/site';

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await getI18n();
  const v = helpFor(locale);
  return localizedBuildMetadata({
    path: '/help',
    title: v.ui.centreTitle,
    description: v.ui.centreLead,
  });
}

export default async function HelpHome() {
  const { m, locale } = await getI18n();
  const v = helpFor(locale);
  const c = HELP_CHROME[locale];
  const items = v.articles.map((a) => ({
    href: `/help/${a.audience}/${a.id}`,
    title: a.title,
    summary: a.summary,
    tag: `${v.ui.audience[a.audience].title} · ${v.ui.platform[a.platform]}`,
    text: [a.title, a.summary, ...a.steps.map((s) => s.say), ...(a.tips ?? [])]
      .join(' ')
      .toLocaleLowerCase(),
  }));

  return (
    <>
      <PageHero
        trail={[{ name: m.common.nav.help, path: '/help' }]}
        eyebrow={SITE.name}
        title={v.ui.centreTitle}
        lead={<p>{v.ui.centreLead}</p>}
      />
      <div className="mx-auto flex max-w-6xl flex-col gap-12 px-6 py-12">
        <div className="max-w-2xl">
          <HelpSearch items={items} label={c.search} hint={c.searchHint} empty={c.noResults} />
        </div>
        <ul className="grid gap-5 md:grid-cols-3">
          {AUDIENCES.map((a) => {
            const list = v.articles.filter((x) => x.audience === a);
            const videos = list.filter((x) => x.video).length;
            const app = list.some((x) => x.platform === 'app');
            return (
              <li key={a}>
                <Link
                  href={`/help/${a}`}
                  className="group flex h-full flex-col gap-4 rounded-card border border-border bg-surface-raised p-6 shadow-sm transition hover:border-emerald-500 hover:shadow-md"
                >
                  <span className="flex gap-2 text-forest-700">
                    {app ? <Smartphone aria-hidden className="size-5" /> : null}
                    <Monitor aria-hidden className="size-5" />
                  </span>
                  <span className="font-heading text-h-3 font-semibold text-ink">
                    {v.ui.audience[a].title}
                  </span>
                  <span className="flex-1 text-small text-ink-muted">{v.ui.audience[a].lead}</span>
                  <span className="flex items-center justify-between text-caption font-semibold text-forest-700">
                    <span className="flex items-center gap-3">
                      <span>{fill(c.guides, { n: list.length })}</span>
                      <span className="flex items-center gap-1">
                        <PlayCircle aria-hidden className="size-4" />
                        {fill(c.videos, { n: videos })}
                      </span>
                    </span>
                    <ArrowRight
                      aria-hidden
                      className="size-5 transition group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1"
                    />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        <p className="text-small text-ink-muted">{c.stuck}</p>
      </div>
    </>
  );
}
