import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ToothIcon } from '@/components/shell/icons';
import { I18nProvider } from '@/lib/i18n/client';
import { getI18n } from '@/lib/i18n/server';
import { CUSTOMER_HOME } from '@/lib/roles';
import { getSession } from '@/lib/server/session';
import { SITE } from '@/lib/site';
import { OnboardingForm } from './onboarding-form';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).m.auth.onboarding.metaTitle };
}

/** First sign-in without an organisation (app OnboardingScreen). */
export default async function OnboardingPage() {
  const session = await getSession();
  if (!session) redirect('/login?next=/onboarding');
  if (session.me.memberships.length) redirect(session.home ?? CUSTOMER_HOME);
  const { m, locale } = await getI18n();
  const t = m.auth.onboarding;
  return (
    <I18nProvider locale={locale} messages={{ auth: m.auth }}>
      <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-hero p-6">
        <div
          aria-hidden
          className="absolute -top-24 -end-20 size-[380px] rounded-full bg-emerald-500/40"
        />
        <div className="relative w-full max-w-lg">
          <div className="mb-6 flex items-center gap-3 text-on-dark">
            <span className="flex size-11 items-center justify-center rounded-pill bg-pill text-ink">
              <ToothIcon className="size-5" />
            </span>
            <span className="font-heading text-h-3 font-bold">{SITE.name}</span>
          </div>
          <h1 className="font-heading text-h-1 font-bold text-on-dark">{t.title}</h1>
          <p className="mt-1 mb-6 text-body text-on-dark-muted">{t.subtitle}</p>
          <OnboardingForm
            defaultName={session.me.name ?? ''}
            defaultCountry={session.me.countryCode ?? 'IN'}
          />
        </div>
      </div>
    </I18nProvider>
  );
}
