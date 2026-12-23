import { LogoMark, Wordmark } from '@/components/brand/logo';

export function Brand({ tone = 'dark' }: { tone?: 'dark' | 'light' }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark tone={tone} className="size-9" />
      <Wordmark tone={tone} className="text-h-3" />
    </span>
  );
}
