import { Menu } from 'lucide-react';
import Link from 'next/link';
import { LanguageSwitcher } from '@/components/i18n/language-switcher';
import { fmt } from '@/lib/i18n/format';
import { getI18n } from '@/lib/i18n/server';
import { SITE } from '@/lib/site';
import { Brand } from './brand';
import { CtaLink, SIGN_IN_HREF, START_HREF } from './cta';
import { PRIMARY_NAV } from './nav';
import { track } from './track';

/**
 * Marketing header. No session lookup; signed-in visitors who press Sign in
 * are sent on to their portal by /login. The mobile menu is a native
 * <details>; the language picker is the only client island.
 */
export async function SiteHeader() {
  const { m } = await getI18n();
  const nav = m.common.nav;
  const cta = m.common.cta;
  return (
    <header className="relative z-20 bg-ground text-on-hero">
      <nav
        aria-label={nav.main}
        className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4"
      >
        <Link
          href="/"
          className="no-underline"
          aria-label={fmt(nav.homeLink, { brand: SITE.name })}
        >
          <Brand tone="light" />
        </Link>
        <ul className="hidden items-center gap-5 lg:flex">
          {PRIMARY_NAV.map((n) => (
            <li key={n.href}>
              <Link
                href={n.href}
                className="text-small font-semibold text-on-hero no-underline hover:text-teal-700"
              >
                {nav[n.key]}
              </Link>
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-2">
          <LanguageSwitcher tone="light" className="hidden md:inline-flex" />
          <Link
            href={SIGN_IN_HREF}
            className="hidden h-10 items-center rounded-button border border-on-hero/25 px-4 text-small font-semibold text-on-hero no-underline hover:bg-on-hero/5 hover:text-on-hero sm:inline-flex"
            {...track('cta_click', { cta: 'header_sign_in' })}
          >
            {cta.signIn}
          </Link>
          <span className="hidden min-[400px]:block">
            <CtaLink
              href={START_HREF}
              cta="header_start"
              className="!h-10 !rounded-[14px] !px-4 text-small"
            >
              {cta.sendCase}
            </CtaLink>
          </span>
          <details className="group relative lg:hidden">
            <summary
              className="flex size-10 cursor-pointer list-none items-center justify-center rounded-pill border border-on-hero/25 [&::-webkit-details-marker]:hidden"
              aria-label={nav.menu}
            >
              <Menu className="size-5" aria-hidden />
            </summary>
            <div className="absolute end-0 mt-2 w-64 rounded-card bg-surface p-3 shadow-card">
              <ul className="flex flex-col">
                {PRIMARY_NAV.map((n) => (
                  <li key={n.href}>
                    <Link
                      href={n.href}
                      className="block rounded-card px-3 py-2.5 text-small font-semibold text-on-hero no-underline hover:bg-on-hero/5 hover:text-teal-700"
                    >
                      {nav[n.key]}
                    </Link>
                  </li>
                ))}
                <li className="min-[400px]:hidden">
                  <Link
                    href={START_HREF}
                    className="block rounded-card px-3 py-2.5 text-small font-semibold text-teal-700 no-underline hover:bg-on-hero/5"
                    {...track('cta_click', { cta: 'menu_start' })}
                  >
                    {cta.sendCase}
                  </Link>
                </li>
                <li>
                  <Link
                    href={SIGN_IN_HREF}
                    className="block rounded-card px-3 py-2.5 text-small font-semibold text-on-hero no-underline hover:bg-on-hero/5 hover:text-teal-700"
                    {...track('cta_click', { cta: 'menu_sign_in' })}
                  >
                    {cta.signIn}
                  </Link>
                </li>
                <li className="mt-2 px-1 md:hidden">
                  <LanguageSwitcher tone="light" className="w-full" />
                </li>
              </ul>
            </div>
          </details>
        </div>
      </nav>
    </header>
  );
}
