import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Brand } from '@/components/marketing/brand';
import { I18nProvider } from '@/lib/i18n/client';
import { getI18n } from '@/lib/i18n/server';
import { CUSTOMER_HOME } from '@/lib/roles';
import { getSession } from '@/lib/server/session';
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
        <div className="relative w-full max-w-lg">
          <div className="mb-6">
            <Brand tone="light" />
          </div>
          <h1 className="font-heading text-h-1 font-bold text-on-hero">{t.title}</h1>
          <p className="mt-1 mb-6 text-body text-on-hero-muted">{t.subtitle}</p>
          <OnboardingForm
            defaultName={session.me.name ?? ''}
            defaultCountry={session.me.countryCode ?? 'IN'}
          />
        </div>
      </div>
    </I18nProvider>
  );
}
