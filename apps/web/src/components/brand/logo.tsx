/** DentaCarve faceted-tooth paths (24×24) — design/brand-dentacarve/mark.svg. */
export const MARK = {
  outline:
    'M4 7.2 7 3.5 12 4.6 17 3.5 20 7.2 18.6 13 16.6 20.6 13.6 15.6 12 15 10.4 15.6 7.4 20.6 5.4 13Z',
  facets:
    'M7 3.5 9.2 10 12 4.6 14.8 10 17 3.5M4 7.2 9.2 10 5.4 13M20 7.2 14.8 10 18.6 13M9.2 10H14.8L12 15ZM9.2 10 10.4 15.6M14.8 10 13.6 15.6',
  core: 'M9.2 10H14.8L12 15Z',
};

/** Faceted tooth. `tone` is the surface it sits on: dark (deep teal) or light (white, mint). */
export function LogoMark({
  tone = 'dark',
  className = 'size-9',
}: {
  tone?: 'dark' | 'light';
  className?: string;
}) {
  const line = tone === 'dark' ? 'var(--color-on-dark)' : 'var(--color-accent)';
  return (
    <svg viewBox="2.4 2.4 19.2 19.4" fill="none" className={`flex-none ${className}`} aria-hidden>
      <path d={MARK.core} fill="var(--color-aqua-400)" />
      <g strokeLinejoin="round" strokeLinecap="round">
        <path d={MARK.facets} strokeWidth={1.3} stroke="var(--color-aqua-400)" />
        <path d={MARK.outline} strokeWidth={1.8} stroke={line} />
      </g>
    </svg>
  );
}

/** "Denta" + teal "Carve" wordmark in the heading font. */
export function Wordmark({
  tone = 'dark',
  className = '',
}: {
  tone?: 'dark' | 'light';
  className?: string;
}) {
  return (
    <span
      className={`font-heading font-bold ${tone === 'light' ? 'text-primary' : 'text-on-dark'} ${className}`}
    >
      Denta<span className={tone === 'light' ? 'text-accent' : 'text-aqua-400'}>Carve</span>
    </span>
  );
}
