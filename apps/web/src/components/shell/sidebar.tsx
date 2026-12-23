'use client';
import { LifeBuoy, Menu, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { LanguageSwitcher } from '@/components/i18n/language-switcher';
import { cn } from '@/lib/cn';
import { useT } from '@/lib/i18n/client';
import { activeHref, type NavGroup } from '@/lib/nav';
import { LogoMark, Wordmark } from '@/components/brand/logo';
import { ICONS } from './icons';
import { useSession } from './session-context';

/** The logo goes to the start page of the portal you are in, not the public site. */
function portalHome(pathname: string): string {
  for (const root of ['/admin', '/designer', '/app']) {
    if (pathname === root || pathname.startsWith(`${root}/`)) return root;
  }
  return '/';
}

function Brand({ subtitle }: { subtitle: string }) {
  const pathname = usePathname();
  return (
    <Link
      href={portalHome(pathname)}
      className="relative flex items-center gap-2.5 text-on-dark no-underline hover:text-on-dark"
    >
      <LogoMark className="size-9" />
      <span className="flex flex-col leading-tight">
        <Wordmark className="text-[18px]" />
        <span className="text-[11px] text-on-dark-muted">{subtitle}</span>
      </span>
    </Link>
  );
}

function NavList({ groups, onNavigate }: { groups: NavGroup[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  const active = activeHref(
    pathname,
    groups.flatMap((g) => g.items.map((i) => i.href)),
  );
  const { areas } = useSession();
  const t = useT('common');
  return (
    <nav aria-label={t.nav.main} className="relative flex flex-col gap-5">
      {groups.map((g) => (
        <div key={g.label} className="flex flex-col gap-1">
          <div className="px-3.5 pb-1 text-[11px] font-semibold tracking-[0.08em] text-on-dark-muted uppercase">
            {g.label}
          </div>
          {g.items.map((item) => {
            const Icon = ICONS[item.icon] ?? ICONS.file!;
            const isActive = item.href === active;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-2.5 rounded-pill px-3.5 py-2.5 text-small no-underline transition-colors',
                  isActive
                    ? 'bg-pill font-semibold text-ink hover:text-ink'
                    : 'font-medium text-on-dark-muted hover:bg-on-dark/10 hover:text-on-dark',
                )}
              >
                <Icon className="size-[18px] flex-none" aria-hidden />
                {item.label}
              </Link>
            );
          })}
        </div>
      ))}
      {areas.length > 1 ? (
        <div className="flex flex-col gap-1">
          <div className="px-3.5 pb-1 text-[11px] font-semibold tracking-[0.08em] text-on-dark-muted uppercase">
            {t.shell.switchArea}
          </div>
          {areas.map((a) => (
            <Link
              key={a.href}
              href={a.href}
              onClick={onNavigate}
              className="rounded-pill px-3.5 py-2 text-small font-medium text-on-dark-muted no-underline hover:bg-on-dark/10 hover:text-on-dark"
            >
              {a.label}
            </Link>
          ))}
        </div>
      ) : null}
    </nav>
  );
}

function Blob() {
  return (
    <svg
      width="260"
      height="260"
      viewBox="0 0 200 200"
      aria-hidden
      className="pointer-events-none absolute bottom-16 -start-24 opacity-20"
    >
      <path
        d="M148 34c22 18 32 50 22 78s-38 52-70 56-62-12-74-40 0-60 22-80 78-32 100-14z"
        className="fill-emerald-500"
      />
    </svg>
  );
}

export function Sidebar({
  groups,
  subtitle,
  footer: footerProp,
  languageSwitcher = false,
  helpHref,
}: {
  groups: NavGroup[];
  subtitle: string;
  footer?: ReactNode;
  /** Help centre for this area (opens in a new tab). */
  helpHref?: string;
  /** Show the language picker above the footer (customer + designer portals). */
  languageSwitcher?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const common = useT('common');
  const t = common.shell;
  const footer =
    languageSwitcher || footerProp || helpHref ? (
      <div className="flex flex-col gap-3">
        {helpHref ? (
          <a
            href={helpHref}
            target="_blank"
            rel="noopener"
            className="flex items-center gap-2.5 rounded-pill px-3.5 py-2 text-small text-on-dark/80 no-underline hover:bg-on-dark/10 hover:text-on-dark"
          >
            <LifeBuoy aria-hidden className="size-4" />
            {common.nav.help}
          </a>
        ) : null}
        {languageSwitcher ? <LanguageSwitcher signedIn className="w-full" /> : null}
        {footerProp}
      </div>
    ) : null;

  return (
    <>
      {/* Desktop */}
      {/* The column stretches with the page (so the dark rail never ends early); the aside inside stays sticky. */}
      <div className="hidden w-60 flex-none bg-forest-950 lg:block">
        {/* Fixed-height rail: brand stays put, the nav scrolls inside it (laptop heights cut the
            last groups off before), the footer card sits at the bottom. */}
        <aside className="sticky top-0 flex h-dvh max-h-dvh flex-col overflow-hidden bg-sidebar text-on-dark">
          <Blob />
          <div className="relative flex-none px-4 pt-6 pb-4">
            <Brand subtitle={subtitle} />
          </div>
          <div
            className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-6 [mask-image:linear-gradient(to_bottom,black_calc(100%-28px),transparent)] [scrollbar-color:var(--color-forest-600)_transparent] [scrollbar-width:thin]"
            tabIndex={-1}
          >
            <NavList groups={groups} />
          </div>
          {footer ? <div className="relative flex-none px-4 pb-5">{footer}</div> : null}
        </aside>
      </div>
      {/* Tablet / mobile top bar + drawer */}
      <div className="sticky top-0 z-30 flex items-center justify-between bg-forest-950 px-4 py-3 lg:hidden">
        <Brand subtitle={subtitle} />
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={t.openNav}
          aria-expanded={open}
          className="flex size-10 items-center justify-center rounded-pill bg-on-dark/10 text-on-dark"
        >
          <Menu className="size-5" />
        </button>
      </div>
      {open ? (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={t.navigation}
        >
          <button
            type="button"
            aria-label={t.closeNav}
            className="absolute inset-0 bg-forest-950/60"
            onClick={() => setOpen(false)}
          />
          <aside className="relative flex h-full w-72 max-w-[85vw] flex-col gap-6 overflow-y-auto bg-sidebar px-4 py-6">
            <div className="flex items-center justify-between">
              <Brand subtitle={subtitle} />
              <button
                type="button"
                aria-label={t.closeNav}
                onClick={() => setOpen(false)}
                className="flex size-9 items-center justify-center rounded-pill bg-on-dark/10 text-on-dark"
              >
                <X className="size-5" />
              </button>
            </div>
            <NavList groups={groups} onNavigate={() => setOpen(false)} />
            {footer ? <div className="mt-auto">{footer}</div> : null}
          </aside>
        </div>
      ) : null}
    </>
  );
}
