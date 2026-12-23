/**
 * Declarative click tracking for the marketing site (SEO workstream contract):
 *
 *   <a href="/login" data-event="cta_click" data-event-props='{"cta":"hero_start"}'>
 *
 * One document listener resolves the nearest `[data-event]` element. Unknown
 * or server-only names are ignored; props are parsed safely and later
 * whitelisted against the catalogue (track() → sanitizeEventProperties), so
 * an attribute can never smuggle personal data. Unmarked links to another
 * site become `outbound_click` (host only); mailto / tel / WhatsApp links
 * become `contact_click`.
 */
import {
  ANALYTICS_EVENTS,
  type AnalyticsEventName,
  type EventDefinition,
  isAnalyticsEventName,
  redactPath,
} from '@dd/shared';

/** The DOM surface the resolver needs (keeps it testable without a DOM). */
export interface ClickElement {
  closest(selector: string): ClickElement | null;
  getAttribute(name: string): string | null;
}

export interface ResolvedClick {
  name: AnalyticsEventName;
  props: Record<string, unknown>;
}

const MAX_PROPS_JSON = 1_000;

/** JSON object or {} — never throws, ignores arrays / primitives / oversized blobs. */
export function parseEventProps(raw: string | null | undefined): Record<string, unknown> {
  if (!raw || raw.length > MAX_PROPS_JSON) return {};
  try {
    const v = JSON.parse(raw) as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function hrefInfo(
  href: string | null,
  ownHost: string,
): { kind: 'internal'; path: string } | { kind: 'external'; host: string } | null {
  if (!href) return null;
  try {
    const u = new URL(href, `https://${ownHost}/`);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    const h = u.hostname.toLowerCase();
    if (h === ownHost.toLowerCase()) return { kind: 'internal', path: redactPath(u.pathname) };
    return { kind: 'external', host: h.replace(/^www\./, '') };
  } catch {
    return null;
  }
}

function contactChannel(href: string | null): 'email' | 'phone' | 'whatsapp' | null {
  if (!href) return null;
  const h = href.trim().toLowerCase();
  if (h.startsWith('mailto:')) return 'email';
  if (h.startsWith('tel:')) return 'phone';
  if (/^https?:\/\/(wa\.me|api\.whatsapp\.com|web\.whatsapp\.com)\//.test(h)) return 'whatsapp';
  return null;
}

/** Resolve a click target into a catalogue event, or null (nothing to track). */
export function resolveClick(target: ClickElement | null, ownHost: string): ResolvedClick | null {
  if (!target || typeof target.closest !== 'function') return null;
  const marked = target.closest('[data-event]');
  if (marked) {
    const name = marked.getAttribute('data-event')?.trim();
    if (!isAnalyticsEventName(name)) return null;
    if ((ANALYTICS_EVENTS[name] as EventDefinition).serverOnly) return null;
    const props = parseEventProps(marked.getAttribute('data-event-props'));
    const link = marked.closest('a[href]');
    const info = hrefInfo(link?.getAttribute('href') ?? null, ownHost);
    if (info?.kind === 'internal' && name === 'cta_click' && props.href === undefined)
      props.href = info.path;
    if (info?.kind === 'external' && name === 'outbound_click' && props.host === undefined)
      props.host = info.host;
    if (typeof props.href === 'string') props.href = redactPath(props.href);
    return { name, props };
  }
  const link = target.closest('a[href]');
  if (!link) return null;
  const href = link.getAttribute('href');
  const channel = contactChannel(href);
  if (channel) return { name: 'contact_click', props: { channel } };
  const info = hrefInfo(href, ownHost);
  if (info?.kind === 'external') return { name: 'outbound_click', props: { host: info.host } };
  return null;
}

/**
 * Impression hooks (`data-event-view`, e.g. pricing_view on a price table):
 * same validation as clicks — catalogue names only, never server-only ones.
 */
export function resolveView(el: ClickElement | null): ResolvedClick | null {
  if (!el) return null;
  const name = el.getAttribute('data-event-view')?.trim();
  if (!isAnalyticsEventName(name)) return null;
  if ((ANALYTICS_EVENTS[name] as EventDefinition).serverOnly) return null;
  return { name, props: parseEventProps(el.getAttribute('data-event-view-props')) };
}
