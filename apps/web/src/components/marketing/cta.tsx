import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { track } from './track';

/** Where "send a case" goes: sign-in, then straight to the new-case form. */
export const START_HREF = '/login?next=/app/new';
export const SIGN_IN_HREF = '/login';

const base =
  'inline-flex h-12 items-center gap-2 whitespace-nowrap rounded-button px-6 font-semibold no-underline focus-visible:outline-2 focus-visible:outline-offset-2';
const styles = {
  primary: `${base} bg-pill text-on-accent hover:text-on-accent focus-visible:outline-teal-600`,
  /** Mustard: the warm second action, dark text. */
  warm: `${base} bg-warm text-on-warm hover:text-on-warm hover:brightness-95`,
  dark: `${base} bg-primary text-on-primary hover:bg-teal-900 hover:text-on-primary`,
  ghostLight: `${base} border border-border bg-surface-raised text-ink hover:bg-mint-200 hover:text-ink`,
};

/** A tracked call-to-action link. `cta` names the placement (e.g. "hero_start"). */
export function CtaLink({
  href,
  cta,
  children,
  variant = 'primary',
  arrow = false,
  className = '',
}: {
  href: string;
  cta: string;
  children: ReactNode;
  variant?: keyof typeof styles;
  arrow?: boolean;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={`${styles[variant]} ${className}`}
      {...track('cta_click', { cta })}
    >
      {children}
      {arrow ? <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden /> : null}
    </Link>
  );
}
