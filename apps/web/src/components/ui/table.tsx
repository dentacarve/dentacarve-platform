import type { HTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export function TableWrap({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'overflow-x-auto rounded-card border border-border bg-surface-raised',
        className,
      )}
      {...props}
    />
  );
}
export function Table({ className, ...props }: HTMLAttributes<HTMLTableElement>) {
  return <table className={cn('w-full border-collapse text-small', className)} {...props} />;
}
export function THead(props: HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className="bg-card" {...props} />;
}
export function Th({ className, ...props }: ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      scope="col"
      className={cn(
        'border-b border-border px-3.5 py-3 text-left text-label font-semibold whitespace-nowrap text-ink',
        className,
      )}
      {...props}
    />
  );
}
export function Tr({ className, ...props }: HTMLAttributes<HTMLTableRowElement>) {
  return <tr className={cn('border-b border-border/70 last:border-0', className)} {...props} />;
}
export function Td({ className, ...props }: TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn('px-3.5 py-3 align-middle text-ink', className)} {...props} />;
}
