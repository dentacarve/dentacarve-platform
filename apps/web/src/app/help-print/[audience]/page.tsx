import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AUDIENCES, articlesIn, helpFor, isAudience, sectionsOf } from '@/content/help';
import { fill, HELP_CHROME } from '@/content/help/chrome';
import { dirOf } from '@/lib/i18n/config';
import { getI18n } from '@/lib/i18n/server';

/**
 * Printable guide for one audience (no site chrome). Open it and print, or let
 * tools/howto save it as apps/web/public/help/pdf/<lang>/dentacarve-<audience>-guide.pdf.
 */
export const dynamicParams = false;
export function generateStaticParams() {
  return AUDIENCES.map((audience) => ({ audience }));
}
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function HelpPrint({ params }: { params: Promise<{ audience: string }> }) {
  const [{ audience }, { locale }] = await Promise.all([params, getI18n()]);
  if (!isAudience(audience)) notFound();
  const v = helpFor(locale);
  const c = HELP_CHROME[locale];
  const sections = sectionsOf(v, audience);
  const year = new Date().getFullYear();

  return (
    <div
      dir={dirOf(locale)}
      lang={locale}
      className="help-print mx-auto max-w-[780px] bg-white px-10 py-10 text-[13px] leading-relaxed text-ink"
    >
      <style>{`
        @page { size: A4; margin: 16mm 14mm 18mm; }
        nextjs-portal { display: none !important; }
        @media print { .help-print { padding: 0 !important; max-width: none !important; } .no-print { display: none !important; } }
        .help-print h2, .help-print h3 { break-after: avoid; }
        .help-print .article { break-inside: avoid-page; }
        .help-print .section { break-before: page; }
      `}</style>

      <header className="flex min-h-[85vh] flex-col justify-center gap-6 rounded-[20px] bg-forest-900 p-12 text-white">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <span className="flex items-center gap-3 self-start">
          <img src="/logo.png" alt="" className="size-12 rounded-xl" />
          <span className="font-heading text-[26px] font-semibold">
            Denta<span className="text-lime-300">Carve</span>
          </span>
        </span>
        <p className="text-[13px] font-semibold tracking-[0.12em] text-lime-300 uppercase">
          {c.printTitle}
        </p>
        <h1 className="font-heading text-[40px] leading-tight font-bold">
          {v.ui.audience[audience].title}
        </h1>
        <p className="max-w-[520px] text-[16px] text-white/85">{v.ui.audience[audience].lead}</p>
        <p className="mt-10 text-[12px] text-white/70">
          dentacarve.com/help · support@dentacarve.com · {year}
        </p>
      </header>

      <nav className="section pt-2">
        <h2 className="font-heading text-[24px] font-bold">{c.contents}</h2>
        <ol className="mt-4 flex flex-col gap-3">
          {sections.map((s, i) => (
            <li key={s.id}>
              <p className="font-semibold">
                {i + 1}. {s.title}
              </p>
              <ul className="mt-1 flex flex-col gap-0.5 ps-5 text-ink-muted">
                {articlesIn(v, audience, s.id).map((a) => (
                  <li key={a.id}>
                    {a.title} <span className="text-[11px]">({v.ui.platform[a.platform]})</span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
        {v.english.has(audience) ? <p className="mt-6 text-ink-muted">{c.englishGuide}</p> : null}
      </nav>

      {sections.map((s, i) => (
        <section key={s.id} className="section flex flex-col gap-6 pt-2">
          <h2 className="border-b-2 border-lime-400 pb-2 font-heading text-[24px] font-bold">
            {i + 1}. {s.title}
          </h2>
          {articlesIn(v, audience, s.id).map((a) => (
            <article key={a.id} className="article flex flex-col gap-2">
              <h3 className="font-heading text-[17px] font-semibold">
                {a.title}{' '}
                <span className="ms-1 rounded-full bg-lime-200 px-2 py-0.5 align-middle text-[10px] font-semibold text-forest-800">
                  {v.ui.platform[a.platform]}
                </span>
              </h3>
              <p className="text-ink-muted">{a.summary}</p>
              {a.needs?.length ? (
                <div className="rounded-lg bg-lime-200/50 px-3 py-2">
                  <p className="font-semibold">{v.ui.needs}</p>
                  <ul className="list-disc ps-5">
                    {a.needs.map((n) => (
                      <li key={n}>{n}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <ol className="flex flex-col gap-1.5">
                {a.steps.map((st, n) => (
                  <li key={st.id} className="flex gap-3">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-forest-800 text-[11px] font-semibold text-lime-300">
                      {n + 1}
                    </span>
                    <span>
                      {st.say}
                      {st.more ? (
                        <span className="block text-[12px] text-ink-muted">{st.more}</span>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ol>
              {a.tips?.length ? (
                <div className="mt-1 rounded-lg border border-border px-3 py-2">
                  <p className="font-semibold">{v.ui.tips}</p>
                  <ul className="list-disc ps-5 text-[12px]">
                    {a.tips.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {a.video ? (
                <p className="text-[11px] text-ink-muted">
                  {v.ui.watch}: dentacarve.com/help/{a.audience}/{a.id}
                </p>
              ) : null}
            </article>
          ))}
        </section>
      ))}
      <p className="mt-10 text-center text-[11px] text-ink-muted">{c.stuck}</p>
      <p className="sr-only">
        {fill(c.guides, { n: v.articles.filter((x) => x.audience === audience).length })}
      </p>
    </div>
  );
}
