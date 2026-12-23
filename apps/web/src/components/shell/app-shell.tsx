import type { ReactNode } from 'react';
import { AnalyticsIdentity } from '@/components/analytics/analytics-identity';
import { getI18n } from '@/lib/i18n/server';
import type { NavGroup } from '@/lib/nav';
import { SessionProvider, type ClientSession } from './session-context';
import { Sidebar } from './sidebar';

/** Gradient top band with a wave bottom edge; page content overlaps it. */
function TopBand() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-0 h-[190px] overflow-hidden bg-band"
    >
      <div className="absolute -top-28 -end-16 size-[340px] rounded-full bg-emerald-500/45" />
      <div className="absolute top-[88px] end-[28%] size-[110px] rounded-full bg-emerald-500/35" />
      <svg
        className="absolute inset-x-0 bottom-0 h-[52px] w-full"
        viewBox="0 0 1440 52"
        preserveAspectRatio="none"
      >
        <path
          d="M0 40 C 240 18, 520 6, 820 24 S 1260 44, 1440 20 L1440 52 L0 52 Z"
          className="fill-ground"
        />
      </svg>
    </div>
  );
}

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
          <TopBand />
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
      <h1 className="font-heading text-h-2 font-semibold text-ink">{t.noAccessTitle}</h1>
      <p className="mt-2 text-small text-ink-muted">{t.noAccessBody}</p>
    </div>
  );
}
