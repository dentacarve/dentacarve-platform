import Link from 'next/link';
import { CookieSettingsButton } from '@/components/analytics/cookie-settings-button';
import { LanguageSwitcher } from '@/components/i18n/language-switcher';
import { servicesFor } from '@/content/services';
import { fmt } from '@/lib/i18n/format';
import { getI18n } from '@/lib/i18n/server';
import { SITE } from '@/lib/site';
import { Brand } from './brand';
import { COMPANY_NAV, LEGAL_NAV } from './nav';
import { track } from './track';

export async function SiteFooter() {
  const { m, locale } = await getI18n();
  const { nav, footer, cta, consent } = m.common;
  const link = 'text-small text-on-dark no-underline hover:text-aqua-300';
  return (
    <footer className="bg-primary text-on-dark">
      <div className="mx-auto grid max-w-6xl gap-10 px-6 py-12 md:grid-cols-[1.3fr_1fr_1fr_0.8fr]">
        <div>
          <Brand />
          <p className="mt-3 max-w-xs text-small">
            {fmt(footer.tagline, { category: m.marketing.home.category })}
          </p>
          <p className="mt-3 text-small">
            <a
              href={`mailto:${SITE.supportEmail}`}
              className={link}
              dir="ltr"
              {...track('contact_click', { channel: 'email', placement: 'footer' })}
            >
              {SITE.supportEmail}
            </a>
          </p>
          <nav aria-label={footer.followUs} className="mt-5">
            <h2 className="text-label font-semibold tracking-[0.08em] text-aqua-300 uppercase">
              {footer.followUs}
            </h2>
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
              {SITE.social.map((s) => (
                <li key={s.name}>
                  <a
                    href={s.url}
                    className={link}
                    target="_blank"
                    rel="me noopener noreferrer"
                    dir="ltr"
                  >
                    {s.name}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div className="mt-5">
            <LanguageSwitcher />
          </div>
        </div>
        <nav aria-label={footer.services}>
          <h2 className="text-label font-semibold tracking-[0.08em] text-aqua-300 uppercase">
            {footer.services}
          </h2>
          <ul className="mt-3 flex flex-col gap-2">
            {servicesFor(locale).map((s) => (
              <li key={s.slug}>
                <Link href={`/services/${s.slug}`} className={link}>
                  {s.shortName}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label={footer.learnMore}>
          <h2 className="text-label font-semibold tracking-[0.08em] text-aqua-300 uppercase">
            {footer.learnMore}
          </h2>
          <ul className="mt-3 flex flex-col gap-2">
            {COMPANY_NAV.map((n) => (
              <li key={n.href}>
                <Link href={n.href} className={link}>
                  {nav[n.key]}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label={footer.legal}>
          <h2 className="text-label font-semibold tracking-[0.08em] text-aqua-300 uppercase">
            {footer.legal}
          </h2>
          <ul className="mt-3 flex flex-col gap-2">
            {LEGAL_NAV.map((n) => (
              <li key={n.href}>
                <Link href={n.href} className={link}>
                  {nav[n.key]}
                </Link>
              </li>
            ))}
            <li>
              <CookieSettingsButton className={`${link} text-start`}>
                {consent.cookieSettings}
              </CookieSettingsButton>
            </li>
            <li>
              <Link href="/login" className={link}>
                {cta.signIn}
              </Link>
            </li>
          </ul>
        </nav>
      </div>
      <div className="border-t border-on-dark/10">
        <p className="mx-auto max-w-6xl px-6 py-5 text-caption text-on-dark-muted">
          {footer.disclaimer}
        </p>
      </div>
    </footer>
  );
}
