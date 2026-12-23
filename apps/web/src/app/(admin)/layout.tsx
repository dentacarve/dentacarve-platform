import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/shell/app-shell';
import { I18nProvider } from '@/lib/i18n/client';
import { MESSAGES } from '@/lib/i18n/messages';
import { ADMIN_NAV, buildNav } from '@/lib/nav';
import { ADMIN_PERMISSIONS, hasAny } from '@/lib/roles';
import { getSession } from '@/lib/server/session';
import { toClientSession } from '@/lib/server/shell';

/**
 * Admin console. Internal and English-only: whatever language the visitor
 * picked elsewhere, the console renders English, left to right.
 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const session = await getSession();
  if (!session) redirect('/login?next=/admin');
  if (!hasAny(session.permissions, ADMIN_PERMISSIONS)) redirect(session.home);
  return (
    <I18nProvider
      locale="en"
      messages={{ common: MESSAGES.en.common, caseKit: MESSAGES.en.caseKit }}
    >
      <div dir="ltr" lang="en">
        <AppShell
          helpHref="/help/admin"
          session={toClientSession(session)}
          nav={buildNav(ADMIN_NAV, session.permissions)}
          subtitle="Admin console"
        >
          {children}
        </AppShell>
      </div>
    </I18nProvider>
  );
}
