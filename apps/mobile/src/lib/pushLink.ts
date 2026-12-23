/**
 * Where an admin broadcast tap goes (pure — unit-tested). The push dashboard
 * sends `data.url` as an app path ("/app/billing"), our scheme
 * ("dentacarve://app/cases/123") or an https page; paths map 1:1 onto the
 * scheme (docs/DEEP-LINKS.md). Anything else is ignored (tap opens the app).
 */
import { APP_SCHEME, parseDeepLink, type DeepLinkTarget } from './deepLinks';

export type PushLinkAction =
  { type: 'screen'; target: DeepLinkTarget } | { type: 'browser'; url: string } | null;

export function normalisePushLink(raw: string | undefined | null): string | null {
  const v = (raw ?? '').trim();
  if (!v || v.length > 300 || /\s/.test(v)) return null;
  if (v.startsWith('/')) return `${APP_SCHEME}://${v.replace(/^\/+/, '')}`;
  if (v.toLowerCase().startsWith(`${APP_SCHEME}://`) || v.startsWith('https://')) return v;
  return null;
}

export function pushLinkAction(
  raw: string | undefined | null,
  allowedHosts: string[] = [],
): PushLinkAction {
  const url = normalisePushLink(raw);
  if (!url) return null;
  const target = parseDeepLink(url, allowedHosts);
  if (target) return { type: 'screen', target };
  return url.startsWith('https://') ? { type: 'browser', url } : null;
}
