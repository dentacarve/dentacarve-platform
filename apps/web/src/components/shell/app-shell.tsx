import type { ReactNode } from 'react';
import { AnalyticsIdentity } from '@/components/analytics/analytics-identity';
import { getI18n } from '@/lib/i18n/server';
import type { NavGroup } from '@/lib/nav';
import { SessionProvider, type ClientSession } from './session-context';
import { Sidebar } from './sidebar';

export function AppShell({
  session,
  nav,
  subtitle,
  children,
  sidebarFooter,
  languageSwitcher = false,
  helpHref,
}: {
  session: ClientSession;
  nav: NavGroup[];
  subtitle: string;
  children: ReactNode;
  sidebarFooter?: ReactNode;
  languageSwitcher?: boolean;
  /** Help centre for this area. */
  helpHref?: string;
}) {
  return (
    <SessionProvider value={session}>
      <AnalyticsIdentity />
      <div className="min-h-dvh bg-ground lg:flex">
        <Sidebar
          groups={nav}
          subtitle={subtitle}
          footer={sidebarFooter}
          languageSwitcher={languageSwitcher}
          helpHref={helpHref}
        />
        <main id="main" className="relative min-w-0 flex-1">
          <div className="relative mx-auto w-full max-w-[1400px] px-4 pt-6 pb-16 md:px-7">
            {children}
          </div>
        </main>
      </div>
    </SessionProvider>
  );
}

export async function Forbidden() {
  const t = (await getI18n()).m.common.shell;
  return (
    <div className="relative mt-24 rounded-card-lg border border-border bg-surface p-10 text-center shadow-card-soft">
      <h1 className="font-heading text-h-2 font-semibold text-primary">{t.noAccessTitle}</h1>
      <p className="mt-2 text-small text-ink-muted">{t.noAccessBody}</p>
    </div>
  );
}
