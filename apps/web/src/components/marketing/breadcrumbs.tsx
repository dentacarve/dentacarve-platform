import Link from 'next/link';
import { getI18n } from '@/lib/i18n/server';
import { breadcrumbJsonLd, type Crumb } from '@/lib/seo/jsonld';
import { JsonLd } from './json-ld';

/** Visible breadcrumb trail plus its BreadcrumbList JSON-LD. The first crumb is always Home. */
export async function Breadcrumbs({
  trail,
  tone = 'dark',
}: {
  trail: Crumb[];
  tone?: 'dark' | 'light';
}) {
  const nav = (await getI18n()).m.common.nav;
  const crumbs: Crumb[] = [{ name: nav.home, path: '/' }, ...trail];
  const link = tone === 'dark' ? 'text-on-dark hover:text-lime-300' : 'text-forest-700';
  return (
    <>
      <nav aria-label={nav.breadcrumb} className="text-caption">
        <ol className="flex flex-wrap items-center gap-1.5">
          {crumbs.map((c, i) => {
            const last = i === crumbs.length - 1;
            return (
              <li key={c.path} className="flex items-center gap-1.5">
                {last ? (
                  <span
                    aria-current="page"
                    className={tone === 'dark' ? 'text-on-dark' : 'text-ink'}
                  >
                    {c.name}
                  </span>
                ) : (
                  <>
                    <Link href={c.path} className={`no-underline ${link}`}>
                      {c.name}
                    </Link>
                    <span
                      aria-hidden
                      className={tone === 'dark' ? 'text-on-dark-muted' : 'text-ink-muted'}
                    >
                      /
                    </span>
                  </>
                )}
              </li>
            );
          })}
        </ol>
      </nav>
      <JsonLd data={breadcrumbJsonLd(crumbs)} />
    </>
  );
}
