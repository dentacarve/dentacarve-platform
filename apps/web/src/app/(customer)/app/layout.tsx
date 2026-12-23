import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { ConsentGate } from '@/components/customer/consent-gate';
import { OpenInAppBanner } from '@/components/customer/open-in-app-banner';
import { OrgCard } from '@/components/customer/org-card';
import { LocaleSync } from '@/components/i18n/locale-sync';
import { AppShell } from '@/components/shell/app-shell';
import { I18nProvider } from '@/lib/i18n/client';
import { localizeNav } from '@/lib/i18n/nav';
import { getI18n, savedLocaleToAdopt } from '@/lib/i18n/server';
import { buildNav, CUSTOMER_NAV } from '@/lib/nav';
import { CUSTOMER_HOME, isStaff } from '@/lib/roles';
import { getSession } from '@/lib/server/session';
import { toClientSession } from '@/lib/server/shell';

/** Customer portal shell: clinics and labs. Staff go to their own areas; new users set up their practice first. */
export default async function CustomerLayout({ children }: { children: ReactNode }) {
  const session = await getSession();
  if (!session) redirect(`/login?next=${CUSTOMER_HOME}`);
  if (isStaff(session.permissions)) redirect(session.home);
  if (!session.me.memberships.length) redirect('/onboarding');
  const [{ locale, m }, adopt] = await Promise.all([
    getI18n(),
    savedLocaleToAdopt(session.me.locale),
  ]);
  const client = { ...toClientSession(session, m.common), alertsHref: '/app/alerts' };
  return (
    <I18nProvider
      locale={locale}
      messages={{ portal: m.portal, account: m.account, caseKit: m.caseKit }}
    >
      {adopt ? <LocaleSync locale={adopt} /> : null}
      <AppShell
        helpHref="/help/dentist"
        session={client}
        nav={localizeNav(buildNav(CUSTOMER_NAV, session.permissions), m.common)}
        subtitle={m.common.shell.clinicPortal}
        sidebarFooter={<OrgCard orgName={session.orgName ?? m.common.shell.yourPractice} />}
        languageSwitcher
      >
        {children}
        <ConsentGate />
        <OpenInAppBanner />
      </AppShell>
    </I18nProvider>
  );
}
