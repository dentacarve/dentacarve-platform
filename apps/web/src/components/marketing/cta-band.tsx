import { getI18n } from '@/lib/i18n/server';
import { CtaLink, START_HREF } from './cta';

/** Closing call to action used at the foot of most marketing pages. */
export async function CtaBand({
  placement,
  title,
  body,
}: {
  placement: string;
  title?: string;
  body?: string;
}) {
  const c = (await getI18n()).m.common.cta;
  return (
    <section className="mx-auto max-w-6xl px-6 pb-16 md:pb-20" aria-labelledby={`cta-${placement}`}>
      <div className="relative flex flex-wrap items-center justify-between gap-6 overflow-hidden rounded-card-lg bg-dark-card px-8 py-9 text-on-dark shadow-card md:px-10">
        <div
          aria-hidden
          className="absolute -top-16 end-48 size-48 rounded-full bg-emerald-500/30"
        />
        <div className="relative max-w-xl">
          <h2 id={`cta-${placement}`} className="font-heading text-[26px] font-bold md:text-[32px]">
            {title ?? c.bandTitle}
          </h2>
          <p className="mt-1 text-small text-on-dark">{body ?? c.bandBody}</p>
        </div>
        <CtaLink href={START_HREF} cta={`${placement}_start`} arrow className="relative">
          {c.sendCase}
        </CtaLink>
      </div>
    </section>
  );
}
