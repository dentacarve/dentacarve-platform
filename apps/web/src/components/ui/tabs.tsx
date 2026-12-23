'use client';
import { Tabs as T } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export const Tabs = T.Root;
export const TabsContent = T.Content;

export function TabsList({
  children,
  className,
  label,
}: {
  children: ReactNode;
  className?: string;
  label: string;
}) {
  return (
    <T.List
      aria-label={label}
      className={cn(
        'inline-flex flex-wrap gap-1 rounded-pill border border-border bg-surface-raised p-1',
        className,
      )}
    >
      {children}
    </T.List>
  );
}
export function TabsTrigger({ value, children }: { value: string; children: ReactNode }) {
  return (
    <T.Trigger
      value={value}
      className="rounded-pill px-3.5 py-1.5 text-small font-semibold text-ink-muted data-[state=active]:bg-primary data-[state=active]:text-on-primary"
    >
      {children}
    </T.Trigger>
  );
}

/** Small segmented control (Occlusal / Buccal / … in the mockups). */
export function Segmented<V extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: V;
  onChange: (v: V) => void;
  options: { value: V; label: string }[];
  label: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex rounded-pill border border-border bg-card p-1"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'rounded-pill px-3 py-1 text-caption font-semibold',
            value === o.value
              ? 'bg-surface-raised text-ink shadow-card-soft'
              : 'text-ink-muted hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
