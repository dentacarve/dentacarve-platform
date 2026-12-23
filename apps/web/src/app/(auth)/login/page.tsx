import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { OpenInAppBanner } from '@/components/customer/open-in-app-banner';
import { LanguageSwitcher } from '@/components/i18n/language-switcher';
import { Rich } from '@/components/marketing/rich-template';
import { ToothIcon } from '@/components/shell/icons';
import { I18nProvider } from '@/lib/i18n/client';
import { getI18n } from '@/lib/i18n/server';
import { safeNext } from '@/lib/roles';
import { getSession } from '@/lib/server/session';
import { SITE } from '@/lib/site';
import { LoginForm } from './login-form';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).m.auth.login.metaTitle };
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  const session = await getSession().catch(() => null);
  if (session) redirect(safeNext(next) ?? session.home);
  const { m, locale } = await getI18n();
  const t = m.auth.login;

  return (
    <I18nProvider locale={locale} messages={{ auth: m.auth }}>
      <div className="grid min-h-dvh bg-ground lg:grid-cols-[1.1fr_1fr]">
        <section className="relative hidden overflow-hidden bg-hero p-12 text-on-dark lg:flex lg:flex-col lg:justify-between">
          <div
            aria-hidden
            className="absolute -top-24 -end-20 size-[380px] rounded-full bg-emerald-500/40"
          />
          <div
            aria-hidden
            className="absolute bottom-20 start-[45%] size-[140px] rounded-full bg-emerald-500/30"
          />
          <div className="relative flex items-center gap-3">
            <span className="flex size-12 items-center justify-center rounded-pill bg-pill text-ink">
              <ToothIcon className="size-6" />
            </span>
            <span className="font-heading text-[28px] font-bold">{SITE.name}</span>
          </div>
          <div className="relative max-w-md rounded-card-lg bg-forest-950/70 p-6">
            <p className="text-small font-semibold tracking-[0.08em] text-lime-300 uppercase">
              {t.eyebrow}
            </p>
            <h1 className="mt-2 font-heading text-h-1 font-bold text-on-dark">{t.heroTitle}</h1>
            <p className="mt-3 text-body text-on-dark-muted">{t.heroBody}</p>
          </div>
        </section>
        <section className="relative flex items-center justify-center p-6">
          <div className="absolute end-6 top-6">
            <LanguageSwitcher tone="light" />
          </div>
          <div className="w-full max-w-md pt-12 lg:pt-0">
            <div className="mb-8 flex items-center gap-3 lg:hidden">
              <span className="flex size-10 items-center justify-center rounded-pill bg-pill text-ink">
                <ToothIcon className="size-5" />
              </span>
              <span className="font-heading text-h-3 font-bold text-ink">{SITE.name}</span>
            </div>
            <LoginForm next={safeNext(next)} />
            <p className="mt-6 text-center text-small text-ink-muted">
              {t.newHere}{' '}
              <Link href="/">
                <Rich text={t.about} slots={{ brand: SITE.name }} />
              </Link>
            </p>
          </div>
        </section>
        {/* Signed out on a phone after tapping a WhatsApp/e-mail link: offer the app for that page. */}
        {safeNext(next) ? <OpenInAppBanner path={safeNext(next)!} /> : null}
      </div>
    </I18nProvider>
  );
}
