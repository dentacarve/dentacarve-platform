'use client';
import { Globe } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useTransition } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api/client';
import { cn } from '@/lib/cn';
import {
  dirOf,
  LOCALE_COOKIE,
  LOCALE_COOKIE_MAX_AGE,
  LOCALE_NAMES,
  LOCALE_QUERY,
  LOCALES,
  type Locale,
} from '@/lib/i18n/config';
import { useLocale, useT } from '@/lib/i18n/client';

export function writeLocaleCookie(l: Locale) {
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${LOCALE_COOKIE}=${l}; Path=/; Max-Age=${LOCALE_COOKIE_MAX_AGE}; SameSite=Lax${secure}`;
}

/**
 * Language picker (native <select>: keyboard and screen-reader friendly, no
 * popover JS). Writes the cookie, saves User.locale when signed in, drops a
 * `?lang=` override from the URL and re-renders the server tree.
 */
export function LanguageSwitcher({
  tone = 'dark',
  signedIn = false,
  className,
}: {
  tone?: 'dark' | 'light';
  /** Also save the choice to the account (PATCH /v1/me). */
  signedIn?: boolean;
  className?: string;
}) {
  const locale = useLocale();
  const t = useT('common');
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  // Confirm in the new language, once the page has re-rendered in it.
  const announce = useRef<Locale | null>(null);
  useEffect(() => {
    if (announce.current && announce.current === locale) {
      announce.current = null;
      toast.success(t.language.saved);
    }
  }, [locale, t.language.saved]);

  const change = (next: Locale) => {
    announce.current = next;
    writeLocaleCookie(next);
    document.documentElement.lang = next;
    document.documentElement.dir = dirOf(next);
    if (signedIn) void api.me.update({ locale: next }).catch(() => undefined);
    start(() => {
      const q = new URLSearchParams(window.location.search);
      if (q.has(LOCALE_QUERY)) {
        q.delete(LOCALE_QUERY);
        const qs = q.toString();
        router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
      }
      router.refresh();
    });
  };

  return (
    <label
      className={cn(
        'relative inline-flex h-10 items-center gap-1.5 rounded-pill border ps-3 pe-2 text-small font-semibold',
        tone === 'dark'
          ? 'border-on-dark/40 text-on-dark hover:bg-on-dark/10'
          : 'border-border bg-surface-raised text-ink hover:bg-lime-200/50',
        pending && 'opacity-60',
        className,
      )}
    >
      <Globe className="size-4 flex-none" aria-hidden />
      <span className="sr-only">{t.language.label}</span>
      <select
        value={locale}
        onChange={(e) => change(e.target.value as Locale)}
        disabled={pending}
        aria-label={t.language.change}
        data-testid="language-switcher"
        className="cursor-pointer appearance-none bg-transparent pe-1 font-semibold outline-none [&>option]:text-ink"
      >
        {LOCALES.map((l) => (
          <option key={l} value={l} lang={l}>
            {LOCALE_NAMES[l]}
          </option>
        ))}
      </select>
    </label>
  );
}
