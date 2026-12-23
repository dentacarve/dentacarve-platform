'use client';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { appLinkFor, mobileOs } from '@/lib/deep-links';
import { fmt } from '@/lib/i18n/format';
import { SITE } from '@/lib/site';
import { useAccountT } from './use-account-t';

const DISMISS_KEY = 'df.openInApp.dismissed';

/**
 * On a phone browser, offers to open the current page in the DentaCarve app
 * (e.g. after tapping a WhatsApp or e-mail link). Hidden on desktop, on pages
 * the app doesn't have, and once dismissed for the session.
 */
export function OpenInAppBanner({ path }: { path?: string }) {
  const pathname = usePathname();
  const [show, setShow] = useState(false);
  const target = appLinkFor(path ?? pathname);
  const t = useAccountT().openInApp;

  useEffect(() => {
    if (!target || !mobileOs(navigator.userAgent)) return;
    if (sessionStorage.getItem(DISMISS_KEY)) return;
    // Client-only check (user agent + session flag), so it must run after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShow(true);
  }, [target]);

  if (!show || !target) return null;
  return (
    <div
      role="region"
      aria-label={t.region}
      className="fixed inset-x-3 bottom-3 z-50 flex items-center gap-3 rounded-2xl border border-border bg-primary p-3 text-on-primary shadow-raised"
    >
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold">{fmt(t.title, { brand: SITE.name })}</p>
        <p className="text-on-primary/75">{t.body}</p>
      </div>
      <a
        href={target}
        className="rounded-full bg-pill px-4 py-2 text-sm font-semibold text-on-accent"
        data-testid="open-in-app"
      >
        {t.open}
      </a>
      <button
        type="button"
        aria-label={t.dismiss}
        className="rounded-full px-2 py-1 text-on-primary/75 hover:text-on-primary"
        onClick={() => {
          sessionStorage.setItem(DISMISS_KEY, '1');
          setShow(false);
        }}
      >
        ✕
      </button>
    </div>
  );
}
