import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CtaBand } from '@/components/marketing/cta-band';
import { JsonLd } from '@/components/marketing/json-ld';
import { PageHero } from '@/components/marketing/page-hero';
import { RichText } from '@/components/marketing/rich-text';
import { GUIDES, type GuideBlock } from '@/content/guides';
import { guideBySlugIn, guidesFor } from '@/content/guides/i18n';
import { serviceBySlugIn } from '@/content/services';
import { intlLocale, type Locale } from '@/lib/i18n/config';
import { fmt as tpl } from '@/lib/i18n/format';
import { getI18n } from '@/lib/i18n/server';
import { articleJsonLd } from '@/lib/seo/jsonld';
import { localizedBuildMetadata } from '@/lib/seo/localized';
import { PAGES } from '@/lib/seo/pages';

export const dynamicParams = false;

export function generateStaticParams() {
  return GUIDES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const [{ slug }, { locale }] = await Promise.all([params, getI18n()]);
  const guide = guideBySlugIn(locale, slug);
  if (!guide) return {};
  return localizedBuildMetadata({
    path: `/guides/${guide.slug}`,
    title: guide.title,
    description: guide.description,
    type: 'article',
    publishedTime: guide.published,
    modifiedTime: guide.updated,
    ownOgImage: true,
  });
}

const fmt = (locale: Locale, iso: string) =>
  new Intl.DateTimeFormat(locale === 'en' ? 'en-IN' : intlLocale(locale), {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${iso}T00:00:00Z`));

function Block({ b }: { b: GuideBlock }) {
  switch (b.type) {
    case 'h2':
      return (
        <h2 id={b.id} className="mt-6 scroll-mt-6 font-heading text-[26px] font-bold">
          {b.text}
        </h2>
      );
    case 'h3':
      return <h3 className="mt-2 font-heading text-h-3 font-semibold">{b.text}</h3>;
    case 'p':
      return (
        <p>
          <RichText text={b.text} />
        </p>
      );
    case 'ul':
    case 'ol': {
      const List = b.type;
      return (
        <List
          className={`${b.type === 'ul' ? 'list-disc' : 'list-decimal'} flex flex-col gap-1.5 ps-6`}
        >
          {b.items.map((i) => (
            <li key={i}>
              <RichText text={i} />
            </li>
          ))}
        </List>
      );
    }
    case 'note':
      return (
        <p
          role="note"
          className="rounded-card border-s-4 border-lime-400 bg-lime-200/60 px-4 py-3 text-small"
        >
          <RichText text={b.text} />
        </p>
      );
    case 'table':
      return (
        <div className="overflow-x-auto rounded-card border border-border bg-surface-raised">
          <table className="w-full min-w-[480px] text-start text-small">
            <caption className="px-4 pt-3 text-start text-caption font-semibold text-ink-muted">
              {b.caption}
            </caption>
            <thead>
              <tr className="border-b border-border">
                {b.head.map((h) => (
                  <th key={h} scope="col" className="px-4 py-2.5 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.rows.map((r) => (
                <tr key={r.join('|')} className="border-b border-border last:border-0">
                  {r.map((c, i) =>
                    i === 0 ? (
                      <th key={i} scope="row" className="px-4 py-2.5 font-semibold">
                        {c}
                      </th>
                    ) : (
                      <td key={i} className="px-4 py-2.5 text-ink-muted">
                        {c}
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

export default async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
  const [{ slug }, { m, locale }] = await Promise.all([params, getI18n()]);
  const guide = guideBySlugIn(locale, slug);
  if (!guide) notFound();
  const t = m.site.guides;
  const toc = guide.body.filter((b): b is Extract<GuideBlock, { type: 'h2' }> => b.type === 'h2');
  const services = guide.services.map((s) => serviceBySlugIn(locale, s)).filter((s) => !!s);
  const more = guidesFor(locale).filter((g) => g.slug !== guide.slug);

  return (
    <>
      <JsonLd data={articleJsonLd(guide)} />
      <PageHero
        trail={[
          { name: m.common.nav.guides, path: PAGES.guides.path },
          { name: guide.title, path: `/guides/${guide.slug}` },
        ]}
        eyebrow={tpl(m.marketing.blocks.guideMeta, { minutes: guide.minutes })}
        title={guide.title}
        lead={<p>{guide.summary}</p>}
      />
      <div className="mx-auto grid max-w-6xl gap-10 px-6 py-12 lg:grid-cols-[1fr_260px]">
        <article
          className="flex min-w-0 max-w-3xl flex-col gap-4 text-body text-ink"
          lang={locale === 'en' ? undefined : 'en'}
          dir={locale === 'en' ? undefined : 'ltr'}
        >
          {locale !== 'en' ? (
            <p
              role="note"
              lang={locale}
              dir={locale === 'ar' ? 'rtl' : 'ltr'}
              className="rounded-card border border-border bg-surface-raised px-4 py-3 text-small text-ink-muted"
            >
              {t.englishOnly}
            </p>
          ) : null}
          <p
            className="text-caption text-ink-muted"
            lang={locale}
            dir={locale === 'ar' ? 'rtl' : 'ltr'}
          >
            {tpl(t.published, { date: fmt(locale, guide.published) })}
            {guide.updated !== guide.published ? (
              <> · {tpl(t.updated, { date: fmt(locale, guide.updated) })}</>
            ) : null}
          </p>
          {guide.body.map((b, i) => (
            <Block key={i} b={b} />
          ))}
        </article>
        <aside className="flex flex-col gap-8 text-small lg:sticky lg:top-6 lg:self-start">
          <nav aria-label={t.onThisPage}>
            <h2 className="text-label font-semibold tracking-[0.08em] text-forest-700 uppercase">
              {t.onThisPage}
            </h2>
            <ul className="mt-3 flex flex-col gap-2">
              {toc.map((h) => (
                <li key={h.id}>
                  <a href={`#${h.id}`}>{h.text}</a>
                </li>
              ))}
            </ul>
          </nav>
          {services.length ? (
            <nav aria-label={t.relatedServices}>
              <h2 className="text-label font-semibold tracking-[0.08em] text-forest-700 uppercase">
                {t.relatedServices}
              </h2>
              <ul className="mt-3 flex flex-col gap-2">
                {services.map((s) => (
                  <li key={s.slug}>
                    <Link href={`/services/${s.slug}`}>{s.name}</Link>
                  </li>
                ))}
                <li>
                  <Link href="/pricing">{t.pricing}</Link>
                </li>
              </ul>
            </nav>
          ) : null}
          <nav aria-label={t.moreGuides}>
            <h2 className="text-label font-semibold tracking-[0.08em] text-forest-700 uppercase">
              {t.moreGuides}
            </h2>
            <ul className="mt-3 flex flex-col gap-2">
              {more.map((g) => (
                <li key={g.slug}>
                  <Link href={`/guides/${g.slug}`}>{g.title}</Link>
                </li>
              ))}
            </ul>
          </nav>
        </aside>
      </div>
      <CtaBand placement={`guide_${guide.slug}`} />
    </>
  );
}
