'use client';
import { Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useT } from '@/lib/i18n/client';

/** Band search (mockup): case ID or tooth → the cases list, filtered. */
export function CaseSearch({ initial = '' }: { initial?: string }) {
  const router = useRouter();
  const [q, setQ] = useState(initial);
  const label = useT('caseKit').search.label;
  return (
    <form
      role="search"
      className="relative w-full max-w-sm"
      onSubmit={(e) => {
        e.preventDefault();
        router.push(`/app/cases${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`);
      }}
    >
      <Search
        className="pointer-events-none absolute top-1/2 start-4 size-4 -translate-y-1/2 text-ink-muted"
        aria-hidden
      />
      <label htmlFor="case-search" className="sr-only">
        {label}
      </label>
      <input
        id="case-search"
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={label}
        className="h-10 w-full rounded-pill border border-transparent bg-surface-raised ps-10 pe-4 text-small text-ink placeholder:text-ink-muted focus:border-focus-border focus:shadow-focus focus:outline-none"
      />
    </form>
  );
}
