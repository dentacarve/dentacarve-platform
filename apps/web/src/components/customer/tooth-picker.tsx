'use client';
import { cn } from '@/lib/cn';
import { fmt } from '@/lib/i18n/format';
import { useAccountT } from './use-account-t';

/** Patient's right on the viewer's left (dentist's view), same order as the app's ToothChart. */
const ROWS: { label: 'upper' | 'lower'; teeth: number[] }[] = [
  { label: 'upper', teeth: [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28] },
  { label: 'lower', teeth: [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38] },
];

/** FDI tooth picker: toggle buttons (keyboard + screen reader friendly), selected in teal. */
export function ToothPicker({
  selected,
  onToggle,
  disabled,
}: {
  selected: number[];
  onToggle: (t: number) => void;
  disabled?: boolean;
}) {
  const t = useAccountT().teeth;
  return (
    <div className="flex flex-col gap-3" role="group" aria-label={t.chart}>
      {ROWS.map((r) => (
        <div key={r.label}>
          <p className="mb-1.5 text-caption font-semibold text-ink-muted">{t[r.label]}</p>
          <div className="grid grid-cols-8 gap-1 sm:grid-cols-16">
            {r.teeth.map((n, i) => {
              const on = selected.includes(n);
              return (
                <button
                  key={n}
                  type="button"
                  disabled={disabled}
                  aria-pressed={on}
                  aria-label={fmt(t.tooth, { n })}
                  onClick={() => onToggle(n)}
                  className={cn(
                    'flex h-11 items-center justify-center rounded-md border text-small font-semibold tabular-nums transition-colors',
                    i === 8 && 'sm:ms-2',
                    on
                      ? 'border-teal-700 bg-teal-600 text-on-accent shadow-card-soft'
                      : 'border-border bg-surface-raised text-ink hover:bg-mint-200',
                  )}
                >
                  {n}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
