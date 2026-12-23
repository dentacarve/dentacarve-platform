'use client';

import { Search } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';

export interface SearchItem {
  href: string;
  title: string;
  summary: string;
  tag: string;
  text: string;
}

/** Instant client-side search over every help article in the visitor's language. */
export function HelpSearch({
  items,
  label,
  hint,
  empty,
}: {
  items: SearchItem[];
  label: string;
  hint: string;
  empty: string;
}) {
  const [q, setQ] = useState('');
  const hits = useMemo(() => {
    const words = q.toLocaleLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    return items.filter((i) => words.every((w) => i.text.includes(w))).slice(0, 12);
  }, [q, items]);

  return (
    <div className="flex flex-col gap-3">
      <label className="relative block">
        <span className="sr-only">{label}</span>
        <Search
          aria-hidden
          className="pointer-events-none absolute start-4 top-1/2 size-5 -translate-y-1/2 text-ink-muted"
        />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={label}
          className="h-14 w-full rounded-full border border-border bg-surface-raised ps-12 pe-5 text-body text-ink shadow-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-lime-300"
        />
      </label>
      {q.trim() ? (
        hits.length ? (
          <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-card border border-border bg-surface-raised">
            {hits.map((h) => (
              <li key={h.href}>
                <Link
                  href={h.href}
                  className="flex flex-col gap-0.5 px-5 py-3 hover:bg-lime-200/40"
                >
                  <span className="text-caption font-semibold text-forest-700">{h.tag}</span>
                  <span className="font-semibold text-ink">{h.title}</span>
                  <span className="line-clamp-1 text-small text-ink-muted">{h.summary}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-small text-ink-muted">{empty}</p>
        )
      ) : (
        <p className="text-small text-ink-muted">{hint}</p>
      )}
    </div>
  );
}
