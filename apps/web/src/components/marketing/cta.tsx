import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { track } from './track';

/** Where "send a case" goes: sign-in, then straight to the new-case form. */
export const START_HREF = '/login?next=/app/new';
export const SIGN_IN_HREF = '/login';

const base =
  'inline-flex h-12 items-center gap-2 whitespace-nowrap rounded-pill px-6 font-semibold no-underline focus-visible:outline-2 focus-visible:outline-offset-2';
const styles = {
  primary: `${base} bg-pill text-ink shadow-card-soft hover:text-ink focus-visible:outline-lime-300`,
  ghostDark: `${base} border border-on-dark/40 text-on-dark hover:bg-on-dark/10 hover:text-on-dark`,
  ghostLight: `${base} border border-border bg-surface-raised text-ink hover:bg-lime-200 hover:text-ink`,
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
