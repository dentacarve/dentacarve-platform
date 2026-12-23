'use client';
import Link from 'next/link';
import { useSubscription } from '@/lib/customer/api';
import { formatCredits } from '@/lib/customer/logic';
import { fmt, useT } from '@/lib/i18n/client';

/** Sidebar footer (mockups): practice name · plan · credits left. */
export function OrgCard({ orgName }: { orgName: string }) {
  const sub = useSubscription();
  const s = sub.data;
  const t = useT('common').shell;
  return (
    <Link
      href="/app/billing"
      className="block rounded-card border border-on-dark/15 bg-on-dark/10 px-4 py-3 text-on-dark no-underline hover:bg-on-dark/15 hover:text-on-dark"
    >
      <span className="block truncate text-small font-bold">{orgName}</span>
      <span className="block truncate text-caption text-on-dark-muted">
        {s
          ? fmt(t.creditsLeft, { plan: s.plan.name, credits: formatCredits(s.creditsBalanceCenti) })
          : sub.isPending
            ? ' '
            : t.payPerCase}
      </span>
    </Link>
  );
}
