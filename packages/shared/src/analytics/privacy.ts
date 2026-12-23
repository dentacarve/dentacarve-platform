/**
 * Privacy helpers shared by the web tracker, the app and the ingest API:
 * path redaction, referrer reduction, attribution parsing and bot detection.
 *
 * the earlier app lesson (components/google-analytics.tsx `redactPath`): a URL can carry a
 * secret (/score/<scorerCode> was a bearer credential), so paths are reduced
 * to a pattern BEFORE they leave the device. the earlier app hard-coded one route; here
 * every id- or token-looking segment is replaced, so new routes are safe by
 * default, and the query string / hash never leave at all.
 */
import type { Touch } from './events';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Prisma cuid / cuid2. */
const CUID_RE = /^c[a-z0-9]{20,32}$/;
const HEX_RE = /^[0-9a-f]{16,}$/i;
const EMAIL_RE = /@|%40/;

/** Path segments that are fixed words even though they contain digits. */
const SAFE_SEGMENTS = new Set(['404', '500', 'v1', 'v2', 'p1', 'p2', 'p3', 'b2b']);

/** Path segments after which the next segment is always a secret. */
const TOKEN_PARENTS = new Set([
  'invite',
  'invites',
  'invitation',
  'invitations',
  'token',
  'tokens',
  'reset',
  'verify',
  'share',
  'shared',
  'magic',
  'callback',
  'local',
]);

function classify(segment: string, prev: string | undefined): string | null {
  if (!segment) return null;
  let s = segment;
  try {
    s = decodeURIComponent(segment);
  } catch {
    return ':token';
  }
  if (prev && TOKEN_PARENTS.has(prev.toLowerCase())) return ':token';
  if (EMAIL_RE.test(s)) return ':redacted';
  if (SAFE_SEGMENTS.has(s.toLowerCase())) return null;
  if (UUID_RE.test(s) || CUID_RE.test(s) || HEX_RE.test(s)) return ':id';
  const digits = (s.match(/\d/g) ?? []).length;
  // Phone numbers, order numbers, case references (DF-2026-000123), numeric ids.
  if (digits >= 4) return ':id';
  // Long mixed tokens (JWTs, base64url, signed keys).
  if (s.length >= 24 && /[A-Za-z]/.test(s) && /[\d_-]/.test(s)) return ':token';
  if (s.length > 60) return ':token';
  return null;
}

/**
 * Reduce a URL or path to a safe pattern: no origin, no query, no hash,
 * ids → `:id`, secrets → `:token`. `/app/cases/clx…/files?t=abc#x` →
 * `/app/cases/:id/files`.
 */
export function redactPath(input: string | null | undefined): string {
  if (!input) return '/';
  let p = String(input).trim();
  const proto = /^[a-z][a-z0-9+.-]*:\/\/[^/]*/i.exec(p);
  if (proto) p = p.slice(proto[0].length);
  p = p.split('#')[0]!.split('?')[0]!;
  if (!p.startsWith('/')) p = `/${p}`;
  const parts = p.split('/');
  const out: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    const seg = parts[i]!;
    if (i > 0 && seg === '') continue;
    const replaced = classify(seg, out[out.length - 1]);
    out.push(replaced ?? seg.replace(/[^A-Za-z0-9_\-.:]/g, '-').slice(0, 60));
  }
  const joined = out.join('/') || '/';
  return (joined.startsWith('/') ? joined : `/${joined}`).slice(0, 300);
}

/** Referrer → host only (never path or query); null for same-site or invalid. */
export function referrerHost(
  referrer: string | null | undefined,
  ownHost?: string | null,
): string | null {
  if (!referrer) return null;
  try {
    const u = new URL(referrer);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    const h = u.hostname.toLowerCase().replace(/^www\./, '');
    if (ownHost && h === ownHost.toLowerCase().replace(/^www\./, '')) return null;
    return h.slice(0, 120);
  } catch {
    return null;
  }
}

const SEARCH_ENGINES: Record<string, string> = {
  google: 'google',
  bing: 'bing',
  'duckduckgo.com': 'duckduckgo',
  'search.yahoo.com': 'yahoo',
  'yandex.': 'yandex',
  'baidu.com': 'baidu',
  'ecosia.org': 'ecosia',
};
const SOCIAL: Record<string, string> = {
  'facebook.com': 'facebook',
  'm.facebook.com': 'facebook',
  'l.facebook.com': 'facebook',
  'instagram.com': 'instagram',
  'l.instagram.com': 'instagram',
  'linkedin.com': 'linkedin',
  'lnkd.in': 'linkedin',
  't.co': 'twitter',
  'x.com': 'twitter',
  'twitter.com': 'twitter',
  'youtube.com': 'youtube',
  'reddit.com': 'reddit',
  'wa.me': 'whatsapp',
  'web.whatsapp.com': 'whatsapp',
};

function classifyReferrer(h: string): { source: string; medium: string } {
  for (const [k, v] of Object.entries(SEARCH_ENGINES))
    if (h === k || h.includes(`${k}.`) || h.endsWith(k) || h.startsWith(k))
      return { source: v, medium: 'organic' };
  for (const [k, v] of Object.entries(SOCIAL))
    if (h === k || h.endsWith(`.${k}`)) return { source: v, medium: 'social' };
  return { source: h, medium: 'referral' };
}

const clean = (v: string | null | undefined, max: number) => {
  if (!v) return undefined;
  const t = v
    .trim()
    .toLowerCase()
    .replace(/[^\w .:/+-]/g, '')
    .slice(0, max);
  return t || undefined;
};
const cleanId = (v: string | null | undefined) =>
  v && /^[A-Za-z0-9_.-]{4,200}$/.test(v) ? v : undefined;

/**
 * Attribution for one landing: UTM tags, click ids (only with marketing
 * consent), referrer host and landing path. Missing UTM is derived the GA way:
 * gclid → google/cpc, search referrer → organic, other site → referral,
 * nothing → (direct)/(none).
 */
export function parseTouch(
  url: string,
  referrer: string | null | undefined,
  opts: { ownHost?: string | null; marketingConsent: boolean; at?: Date },
): Touch {
  let u: URL;
  try {
    u = new URL(url, 'https://placeholder.invalid');
  } catch {
    u = new URL('https://placeholder.invalid/');
  }
  const q = u.searchParams;
  const t: Touch = {
    source: clean(q.get('utm_source'), 100),
    medium: clean(q.get('utm_medium'), 100),
    campaign: clean(q.get('utm_campaign'), 150),
    term: clean(q.get('utm_term'), 150),
    content: clean(q.get('utm_content'), 150),
    landingPath: redactPath(u.pathname),
    at: (opts.at ?? new Date()).toISOString(),
  };
  const gclid = cleanId(q.get('gclid') ?? q.get('gbraid') ?? q.get('wbraid'));
  const fbclid = cleanId(q.get('fbclid'));
  const msclkid = cleanId(q.get('msclkid'));
  const li = cleanId(q.get('li_fat_id'));
  if (opts.marketingConsent) {
    if (gclid) t.gclid = gclid;
    if (fbclid) t.fbclid = fbclid;
    if (msclkid) t.msclkid = msclkid;
    if (li) t.li_fat_id = li;
  }
  const ref = referrerHost(referrer, opts.ownHost);
  if (ref) t.referrerHost = ref;
  if (!t.source) {
    if (gclid) Object.assign(t, { source: 'google', medium: t.medium ?? 'cpc' });
    else if (msclkid) Object.assign(t, { source: 'bing', medium: t.medium ?? 'cpc' });
    else if (fbclid) Object.assign(t, { source: 'facebook', medium: t.medium ?? 'paid_social' });
    else if (li) Object.assign(t, { source: 'linkedin', medium: t.medium ?? 'paid_social' });
    else if (ref) {
      const c = classifyReferrer(ref);
      t.source = c.source;
      t.medium = t.medium ?? c.medium;
    }
  }
  for (const k of Object.keys(t) as (keyof Touch)[]) if (t[k] === undefined) delete t[k];
  return t;
}

/** A touch with no campaign, click id or external referrer (typed URL / bookmark / same-site). */
export function isDirectTouch(t: Touch | null | undefined): boolean {
  return !t || !t.source;
}

/** Remove click ids (marketing consent withdrawn / never given). */
export function stripClickIds(t: Touch): Touch {
  const { gclid: _g, fbclid: _f, msclkid: _m, li_fat_id: _l, ...rest } = t;
  return rest;
}

/**
 * Bots, crawlers, link-preview fetchers, uptime monitors and headless
 * browsers. Missing UA is treated as a bot (real browsers always send one).
 */
const BOT_RE =
  /bot\b|bot\/|crawl|spider|slurp|scrap|fetch|preview|headless|phantomjs|puppeteer|playwright|selenium|lighthouse|pagespeed|gtmetrix|pingdom|uptime|monitor|statuscake|facebookexternalhit|facebookcatalog|embedly|quora link|whatsapp\/|telegrambot|skypeuripreview|slackbot|discordbot|bingpreview|google-inspectiontool|apis-google|mediapartners|adsbot|feedfetcher|curl\/|wget\/|python-requests|python-urllib|aiohttp|httpclient|okhttp\/[0-3]\.|go-http-client|java\/|libwww|node-fetch|axios\/|undici/i;

export function isBotUserAgent(ua: string | null | undefined): boolean {
  if (!ua || ua.trim().length < 8) return true;
  return BOT_RE.test(ua);
}

/** Coarse UA buckets (the earlier app lib/analytics-session.ts parser) — never the raw UA. */
export function uaBuckets(ua: string | null | undefined): {
  browser?: string;
  os?: string;
  device?: 'mobile' | 'tablet' | 'desktop';
} {
  if (!ua) return {};
  let browser: string | undefined;
  if (/Edg\//.test(ua)) browser = 'Edge';
  else if (/OPR\/|Opera/.test(ua)) browser = 'Opera';
  else if (/SamsungBrowser\//.test(ua)) browser = 'Samsung';
  else if (/Chrome\//.test(ua)) browser = 'Chrome';
  else if (/Firefox\//.test(ua)) browser = 'Firefox';
  else if (/Safari\//.test(ua)) browser = 'Safari';
  let os: string | undefined;
  if (/Android/.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/.test(ua)) os = 'iOS';
  else if (/Mac OS X/.test(ua)) os = 'macOS';
  else if (/Windows/.test(ua)) os = 'Windows';
  else if (/Linux/.test(ua)) os = 'Linux';
  const device = /iPad|Tablet/.test(ua)
    ? 'tablet'
    : /Mobile|Android|iPhone|iPod/.test(ua)
      ? 'mobile'
      : 'desktop';
  return { browser, os, device };
}
