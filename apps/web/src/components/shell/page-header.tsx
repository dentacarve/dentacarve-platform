'use client';
import { ArrowLeft, Bell, LogOut } from 'lucide-react';
import Link from 'next/link';
import { DropdownMenu } from 'radix-ui';
import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { analyticsSignOut } from '@/lib/analytics';
import { api, bffAuth } from '@/lib/api/client';
import { initials } from '@/lib/format';
import { fmt, useT } from '@/lib/i18n/client';
import { useSession } from './session-context';

function UserChip() {
  const s = useSession();
  const t = useT('common').shell;
  const roles = useT('common').roles as Record<string, string>;
  const roleName = (code: string) =>
    roles[code] ?? code.replace(/^ORG_/, '').replace(/_/g, ' ').toLowerCase();
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className="flex items-center gap-2 rounded-pill py-1 ps-1 pe-2 text-on-hero hover:bg-on-hero/5"
          aria-label={fmt(t.accountMenu, { name: s.name })}
        >
          <span className="flex size-9 items-center justify-center rounded-pill bg-mint-200 text-small font-bold text-primary">
            {initials(s.name)}
          </span>
          <span className="hidden text-small font-semibold sm:inline">{s.name}</span>
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-50 min-w-56 rounded-card border border-border bg-surface-raised p-2 shadow-card"
        >
          <div className="px-3 py-2">
            <p className="text-small font-semibold text-ink">{s.name}</p>
            <p className="text-caption text-ink-muted">{s.email ?? ''}</p>
            <p className="mt-1 text-caption text-ink-muted">
              {s.orgName}
              {s.roleCode ? ` · ${roleName(s.roleCode)}` : ''}
            </p>
          </div>
          <DropdownMenu.Separator className="my-1 h-px bg-border" />
          <DropdownMenu.Item
            onSelect={async () => {
              await analyticsSignOut();
              await bffAuth
                .request('POST', '/api/auth/logout', { anonymous: true })
                .catch(() => undefined);
              // Full reload on purpose: drops all client caches after the session changes.
              // eslint-disable-next-line @next/next/no-location-assign-relative-destination
              window.location.assign('/login');
            }}
            className="flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-small text-ink outline-none data-[highlighted]:bg-card"
          >
            <LogOut className="size-4 rtl:-scale-x-100" aria-hidden /> {t.signOut}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Bell: a live inbox link with an unread dot in the customer portal; hidden elsewhere. */
function AlertsBell() {
  const s = useSession();
  const t = useT('common').shell;
  const unread = useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: () => api.notifications.unreadCount(),
    enabled: !!s.alertsHref,
    refetchInterval: 60_000,
  });
  const cls =
    'relative flex size-10 items-center justify-center rounded-pill border border-on-hero/25 bg-on-hero/5 text-on-hero';
  // Staff portals have no alerts inbox: show no bell rather than one that does nothing.
  if (!s.alertsHref) return null;
  const n = unread.data?.count ?? 0;
  return (
    <Link
      href={s.alertsHref}
      className={`${cls} no-underline hover:bg-on-hero/10 hover:text-on-hero`}
      aria-label={n ? fmt(t.alertsUnread, { count: n }) : t.alerts}
    >
      <Bell className="size-[18px]" aria-hidden />
      {n ? (
        <span
          className="absolute top-1.5 end-2 size-2.5 rounded-pill bg-mustard-500 ring-2 ring-ground"
          aria-hidden
        />
      ) : null}
    </Link>
  );
}

/** Title row of a portal page. */
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  back,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  /** One line under the title (customer dashboard greeting). */
  description?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <header className="relative mb-6 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-3 pt-1 md:grid-cols-[minmax(240px,1fr)_minmax(0,auto)]">
      <div className="min-w-0 md:row-span-2">
        {back ? (
          <Link
            href={back.href}
            className="mb-1 inline-flex items-center gap-1 text-small font-semibold text-teal-700 no-underline hover:text-teal-950"
          >
            <ArrowLeft className="size-3.5 rtl:-scale-x-100" aria-hidden /> {back.label}
          </Link>
        ) : eyebrow ? (
          <p className="mb-1 text-small text-on-hero-muted">{eyebrow}</p>
        ) : null}
        <h1 className="font-heading text-h-2 font-bold text-on-hero md:text-[32px] md:leading-[38px]">
          {title}
        </h1>
        {description ? <p className="mt-1.5 text-body text-on-hero">{description}</p> : null}
      </div>
      {/* Bell and account chip stay top-right. Page buttons: own row on phones, under the chip from md up. */}
      <div className="flex items-center gap-2.5 justify-self-end">
        <AlertsBell />
        <UserChip />
      </div>
      {actions ? (
        <div className="col-span-2 flex min-w-0 flex-wrap items-center gap-2.5 md:col-span-1 md:col-start-2 md:justify-end">
          {actions}
        </div>
      ) : null}
    </header>
  );
}

/** Mint notice strip that sits on the band's lower edge (mockups: audit/version notes). */
export function BandNotice({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="relative mb-6 flex flex-wrap items-center justify-between gap-3 rounded-pill bg-mint-200 px-5 py-2.5 text-small font-semibold text-teal-800">
      <span>{children}</span>
      {action}
    </div>
  );
}
