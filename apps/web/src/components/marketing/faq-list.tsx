import { track } from './track';

export interface FaqItem {
  q: string;
  a: string;
}

/** Native <details> accordion (no client JS). Each summary is a faq_expand hook. */
export function FaqList({ items, source }: { items: FaqItem[]; source: string }) {
  return (
    <div className="flex flex-col gap-3">
      {items.map((f, i) => (
        <details
          key={f.q}
          className="group rounded-card border border-border bg-surface-raised p-5 shadow-card-soft"
        >
          <summary
            className="cursor-pointer list-none font-semibold text-ink marker:hidden [&::-webkit-details-marker]:hidden"
            {...track('faq_expand', { faq: `${source}_q${i + 1}`, placement: source })}
          >
            <span className="flex items-center justify-between gap-3">
              {f.q}
              <span
                aria-hidden
                className="text-forest-700 transition-transform group-open:rotate-45"
              >
                +
              </span>
            </span>
          </summary>
          <p className="mt-3 text-small text-ink-muted">{f.a}</p>
        </details>
      ))}
    </div>
  );
}
