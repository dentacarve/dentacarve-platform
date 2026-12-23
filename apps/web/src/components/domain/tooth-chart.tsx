'use client';
import { cn } from '@/lib/cn';
import { fmt, useT } from '@/lib/i18n/client';

const UPPER = [
  [18, 17, 16, 15, 14, 13, 12, 11],
  [21, 22, 23, 24, 25, 26, 27, 28],
];
const LOWER = [
  [48, 47, 46, 45, 44, 43, 42, 41],
  [31, 32, 33, 34, 35, 36, 37, 38],
];

/** FDI tooth chart (read-only), selected teeth in teal. */
export function ToothChart({ selected }: { selected: number[] }) {
  const t = useT('caseKit').teeth;
  const cell = (n: number) => (
    <li
      key={n}
      aria-label={`${fmt(t.toothAria, { n })}${selected.includes(n) ? t.selected : ''}`}
      className={cn(
        'flex h-7 items-center justify-center rounded-sm border text-[12px] font-semibold tabular-nums',
        selected.includes(n)
          ? 'border-teal-600 bg-teal-600 text-on-accent'
          : 'border-border bg-surface-raised text-ink',
      )}
    >
      {n}
    </li>
  );
  return (
    // FDI chart keeps the clinical left/right layout in every language (dir="ltr").
    <div className="flex flex-col gap-2" dir="ltr">
      {[
        [t.upper, UPPER],
        [t.lower, LOWER],
      ].map(([label, rows]) => (
        <div key={label as string}>
          <p className="mb-1 text-caption text-ink-muted">{label as string}</p>
          {(rows as number[][]).map((r, i) => (
            <ul key={i} className="mb-1 grid grid-cols-8 gap-1">
              {r.map(cell)}
            </ul>
          ))}
        </div>
      ))}
    </div>
  );
}
