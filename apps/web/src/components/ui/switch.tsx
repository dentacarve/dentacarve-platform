'use client';
import { Switch as S } from 'radix-ui';
import { cn } from '@/lib/cn';

export function Switch({
  checked,
  onCheckedChange,
  disabled,
  label,
  className,
  id,
}: {
  checked: boolean;
  onCheckedChange?: (v: boolean) => void;
  disabled?: boolean;
  /** Accessible name (visually hidden when no visible label is associated). */
  label: string;
  className?: string;
  id?: string;
}) {
  return (
    <S.Root
      id={id}
      checked={checked}
      onCheckedChange={onCheckedChange}
      disabled={disabled}
      aria-label={label}
      className={cn(
        'relative inline-flex h-6 w-10 shrink-0 cursor-pointer items-center rounded-pill border border-transparent transition-colors focus-visible:outline-none focus-visible:shadow-focus disabled:cursor-not-allowed disabled:opacity-50',
        checked ? 'bg-forest-700' : 'bg-ink-muted/45',
        className,
      )}
    >
      <S.Thumb className="block size-5 translate-x-0.5 rounded-pill bg-surface-raised shadow-raised/30 transition-transform data-[state=checked]:translate-x-[18px]" />
    </S.Root>
  );
}
