import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { LocaleSync } from '@/components/i18n/locale-sync';
import { AppShell } from '@/components/shell/app-shell';
import { I18nProvider } from '@/lib/i18n/client';
import { localizeNav } from '@/lib/i18n/nav';
import { getI18n, savedLocaleToAdopt } from '@/lib/i18n/server';
import { buildNav, DESIGNER_NAV } from '@/lib/nav';
import { DESIGNER_PERMISSIONS, hasAny } from '@/lib/roles';
import { getSession } from '@/lib/server/session';
import { toClientSession } from '@/lib/server/shell';

export default async function DesignerLayout({ children }: { children: ReactNode }) {
  const session = await getSession();
  if (!session) redirect('/login?next=/designer');
  if (!hasAny(session.permissions, DESIGNER_PERMISSIONS)) redirect(session.home);
  const [{ locale, m }, adopt] = await Promise.all([
    getI18n(),
    savedLocaleToAdopt(session.me.locale),
  ]);
  return (
    <I18nProvider locale={locale} messages={{ designer: m.designer, caseKit: m.caseKit }}>
      {adopt ? <LocaleSync locale={adopt} /> : null}
      <AppShell
        helpHref="/help/designer"
        session={toClientSession(session, m.common)}
        nav={localizeNav(buildNav(DESIGNER_NAV, session.permissions), m.common)}
        subtitle={m.common.shell.designerWorkspace}
        languageSwitcher
      >
        {children}
      </AppShell>
    </I18nProvider>
  );
}
