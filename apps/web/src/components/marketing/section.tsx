import type { ReactNode } from 'react';

/** Standard content section with an eyebrow + H2 heading. */
export function Section({
  id,
  eyebrow,
  title,
  intro,
  children,
  className = '',
}: {
  id: string;
  eyebrow?: string;
  title: string;
  intro?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={`mx-auto max-w-6xl scroll-mt-6 px-6 py-14 md:py-16 ${className}`}
    >
      {eyebrow ? (
        <p className="text-label font-semibold tracking-[0.08em] text-teal-700 uppercase">
          {eyebrow}
        </p>
      ) : null}
      <h2
        id={`${id}-title`}
        className="mt-2 max-w-3xl font-heading text-[28px] leading-tight font-bold md:text-[36px] text-primary"
      >
        {title}
      </h2>
      {intro ? <div className="mt-3 max-w-2xl text-body text-ink-muted">{intro}</div> : null}
      {children ? <div className="mt-8">{children}</div> : null}
    </section>
  );
}
