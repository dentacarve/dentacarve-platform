import { useId } from 'react';

/** DentaCarve faceted-tooth paths (24×24) — design/brand-dentacarve/mark.svg. */
export const MARK = {
  outline:
    'M4 7.2 7 3.5 12 4.6 17 3.5 20 7.2 18.6 13 16.6 20.6 13.6 15.6 12 15 10.4 15.6 7.4 20.6 5.4 13Z',
  facets:
    'M7 3.5 9.2 10 12 4.6 14.8 10 17 3.5M4 7.2 9.2 10 5.4 13M20 7.2 14.8 10 18.6 13M9.2 10H14.8L12 15ZM9.2 10 10.4 15.6M14.8 10 13.6 15.6',
  core: 'M9.2 10H14.8L12 15Z',
};

/** Lime faceted tooth on the forest tile: the DentaCarve logo mark. */
export function LogoMark({ className = 'size-9' }: { className?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <span
      className={`flex flex-none items-center justify-center rounded-[28%] bg-[linear-gradient(135deg,#04221C,#0F5240_60%,#1F8A5E)] ${className}`}
      aria-hidden
    >
      <svg viewBox="0 0 24 24" fill="none" className="size-[72%]">
        <defs>
          <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="4" y1="3" x2="20" y2="21">
            <stop offset="0" stopColor="#D4F08A" />
            <stop offset="0.5" stopColor="#B8E655" />
            <stop offset="1" stopColor="#8FD14F" />
          </linearGradient>
        </defs>
        <g stroke={`url(#${id})`} strokeLinejoin="round" strokeLinecap="round">
          <path d={MARK.outline} strokeWidth={1.8} />
          <path d={MARK.facets} strokeWidth={1.3} opacity={0.75} />
        </g>
        <path d={MARK.core} fill="#B8E655" opacity={0.9} />
      </svg>
    </span>
  );
}

/** "Denta" + lime "Carve" wordmark in the heading font. */
export function Wordmark({
  tone = 'dark',
  className = '',
}: {
  tone?: 'dark' | 'light';
  className?: string;
}) {
  return (
    <span
      className={`font-heading font-bold ${tone === 'light' ? 'text-ink' : 'text-on-dark'} ${className}`}
    >
      Denta<span className={tone === 'light' ? 'text-forest-800' : 'text-lime-400'}>Carve</span>
    </span>
  );
}
