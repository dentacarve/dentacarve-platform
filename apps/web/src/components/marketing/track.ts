/**
 * Tracking hooks for the event layer (docs/GROWTH-AGENT-RULES.md §9). The
 * marketing pages only mark elements; the global listeners in
 * components/analytics turn them into events. Names and allowed props come
 * from the shared catalogue, so a wrong prop key fails typecheck instead of
 * being silently stripped at ingest. Never put PII in props.
 *
 *  - Click events (cta_click, contact_click, outbound_click, faq_expand) →
 *    `data-event`, fired by the document click listener.
 *  - Impressions (pricing_view) → `data-event-view`, fired once per page when
 *    20% of the element is on screen.
 */
import type { AnalyticsEventProps } from '@dd/shared';

type ClickEvent = 'cta_click' | 'contact_click' | 'outbound_click' | 'faq_expand';
type ViewEvent = 'pricing_view';
export type TrackedEvent = ClickEvent | ViewEvent;

const VIEW_EVENTS: ReadonlySet<TrackedEvent> = new Set<ViewEvent>(['pricing_view']);

export function track<E extends TrackedEvent>(
  event: E,
  props?: AnalyticsEventProps<E>,
): Record<string, string> {
  const attr = VIEW_EVENTS.has(event) ? 'data-event-view' : 'data-event';
  const out: Record<string, string> = { [attr]: event };
  if (props && Object.keys(props).length) out[`${attr}-props`] = JSON.stringify(props);
  return out;
}
