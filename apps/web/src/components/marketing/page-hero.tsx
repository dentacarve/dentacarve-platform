import type { ReactNode } from 'react';
import type { Crumb } from '@/lib/seo/jsonld';
import { Breadcrumbs } from './breadcrumbs';

/** Inner-page header band: breadcrumbs, eyebrow, the page's single H1, lead and actions. */
export function PageHero({
  trail,
  eyebrow,
  title,
  lead,
  children,
}: {
  trail: Crumb[];
  eyebrow?: string;
  title: string;
  lead?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="relative overflow-hidden bg-band text-on-dark">
      <div
        aria-hidden
        className="absolute -top-24 -end-20 size-[320px] rounded-full bg-emerald-500/25"
      />
      <div className="relative mx-auto max-w-6xl px-6 pt-8 pb-14 md:pt-10 md:pb-20">
        <Breadcrumbs trail={trail} />
        {eyebrow ? (
          <p className="mt-6 text-label font-semibold tracking-[0.08em] text-lime-300 uppercase">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="mt-3 max-w-3xl font-heading text-[34px] leading-[1.1] font-bold tracking-tight md:text-[48px]">
          {title}
        </h1>
        {lead ? (
          <div className="mt-4 max-w-2xl text-body text-on-dark md:text-[18px]">{lead}</div>
        ) : null}
        {children ? <div className="mt-7 flex flex-wrap gap-3">{children}</div> : null}
      </div>
    </section>
  );
}
