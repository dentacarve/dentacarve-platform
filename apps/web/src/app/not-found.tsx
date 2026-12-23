import type { Metadata } from 'next';
import Link from 'next/link';
import { Brand } from '@/components/marketing/brand';
import { CtaLink, START_HREF } from '@/components/marketing/cta';
import { guidesFor } from '@/content/guides/i18n';
import { getI18n } from '@/lib/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.site.notFound.metaTitle, robots: { index: false, follow: true } };
}

const LINKS = [
  { href: '/services', key: 'services' },
  { href: '/pricing', key: 'pricing' },
  { href: '/how-it-works', key: 'howItWorks' },
  { href: '/scanners-and-file-formats', key: 'scanners' },
  { href: '/faq', key: 'faq' },
  { href: '/contact', key: 'contact' },
] as const;

export default async function NotFound() {
  const { m, locale } = await getI18n();
  const t = m.site.notFound;
  return (
    <div className="flex min-h-dvh flex-col bg-ground text-ink">
      <header className="bg-forest-950">
        <div className="mx-auto max-w-6xl px-6 py-4">
          <Link href="/" className="no-underline" aria-label={t.home}>
            <Brand />
          </Link>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-3xl flex-1 px-6 py-16">
        <p className="text-label font-semibold tracking-[0.08em] text-forest-700 uppercase">
          {t.eyebrow}
        </p>
        <h1 className="mt-2 font-heading text-h-1 font-bold">{t.title}</h1>
        <p className="mt-3 text-body text-ink-muted">{t.body}</p>
        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {LINKS.map((l) => (
            <li key={l.href}>
              <Link
                href={l.href}
                className="block rounded-card border border-border bg-surface-raised px-4 py-3 font-semibold text-ink no-underline shadow-card-soft hover:border-forest-700 hover:text-ink"
              >
                {t.links[l.key]}
              </Link>
            </li>
          ))}
        </ul>
        <h2 className="mt-10 font-heading text-h-3 font-semibold">{t.guides}</h2>
        <ul className="mt-3 flex flex-col gap-2">
          {guidesFor(locale).map((g) => (
            <li key={g.slug}>
              <Link href={`/guides/${g.slug}`}>{g.title}</Link>
            </li>
          ))}
        </ul>
        <div className="mt-10 flex flex-wrap gap-3">
          <CtaLink href="/" cta="404_home" variant="ghostLight">
            {t.goHome}
          </CtaLink>
          <CtaLink href={START_HREF} cta="404_start" arrow>
            {m.common.cta.sendCase}
          </CtaLink>
        </div>
      </main>
    </div>
  );
}
