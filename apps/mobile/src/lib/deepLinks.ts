/**
 * Deep links → app screens.
 *
 * The app answers two kinds of link:
 *  - its own scheme, `dentaforge://…` (works today: WhatsApp/e-mail links go
 *    through the web "Open in app" banner, scanner OAuth returns here directly);
 *  - the customer web portal's https URLs (`https://<domain>/app/…`), once the
 *    real domain is set up for Universal Links / Android App Links
 *    (see docs/DEEP-LINKS.md).
 *
 * Paths mirror the web portal, so `dentaforge://app/cases/123` and
 * `https://<domain>/app/cases/123` open the same screen. Short forms
 * (`dentaforge://case/123`) are accepted too.
 *
 * Pure function — no React Native imports — so it is unit-tested directly.
 */

export const APP_SCHEME = 'dentaforge';

export type DeepLinkTarget =
  | { screen: 'CaseDetail'; params: { caseId: string } }
  | { screen: 'Preview'; params: { caseId: string } }
  | { screen: 'Payment'; params: { caseId: string } }
  | { screen: 'PaymentStatus'; params: { paymentId: string } }
  | { screen: 'Main'; params: { screen: 'Cases' | 'Alerts' | 'Account' } }
  | { screen: 'NewOrder' }
  | { screen: 'Plan' }
  | { screen: 'Invoices' }
  | { screen: 'Statements' }
  | { screen: 'NotificationPreferences' }
  | { screen: 'ConnectedScanners' };

/** Ids we accept in a link: cuid/uuid-ish, no path tricks. */
const ID = /^[A-Za-z0-9_-]{1,64}$/;

function webHost(domain: string): string {
  return domain
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '')
    .toLowerCase();
}

/**
 * Turn a URL into a screen, or null if it isn't ours / isn't recognised.
 * `allowedHosts` are the web hosts whose https links we treat as app links.
 */
export function parseDeepLink(url: string, allowedHosts: string[] = []): DeepLinkTarget | null {
  // Parsed by hand: React Native's built-in URL class doesn't implement
  // hostname/pathname, so `new URL()` can't be used on device.
  const m = /^([a-z][a-z0-9+.-]*):\/\/([^/?#]*)([^?#]*)/i.exec(url.trim());
  if (!m) return null;
  const scheme = m[1]!.toLowerCase();
  const host = m[2]!.toLowerCase();
  const path = m[3] ?? '';
  let segments: string[];
  if (scheme === APP_SCHEME) {
    // dentaforge://case/123 → host "case", path "/123"; dentaforge:///case/123 → empty host.
    segments = [host, ...path.split('/')].filter(Boolean);
  } else if (scheme === 'https' && allowedHosts.map(webHost).includes(host)) {
    segments = path.split('/').filter(Boolean);
  } else {
    return null;
  }
  segments = segments.map((s) => {
    try {
      return decodeURIComponent(s);
    } catch {
      return s;
    }
  });
  // Web paths live under /app; the short app forms don't.
  if (segments[0] === 'app') segments = segments.slice(1);
  const [a, b, c] = segments;

  switch (a) {
    case undefined:
    case 'cases':
    case 'case': {
      if (!b) return { screen: 'Main', params: { screen: 'Cases' } };
      if (!ID.test(b)) return null;
      if (c === 'review' || c === 'preview') return { screen: 'Preview', params: { caseId: b } };
      if (c === 'pay') return { screen: 'Payment', params: { caseId: b } };
      return { screen: 'CaseDetail', params: { caseId: b } };
    }
    case 'payments':
    case 'payment':
      if (b && ID.test(b)) return { screen: 'PaymentStatus', params: { paymentId: b } };
      return null;
    case 'alerts':
      return { screen: 'Main', params: { screen: 'Alerts' } };
    case 'account':
      if (b === 'notifications') return { screen: 'NotificationPreferences' };
      return { screen: 'Main', params: { screen: 'Account' } };
    case 'notifications':
      return { screen: 'NotificationPreferences' };
    case 'new':
      return { screen: 'NewOrder' };
    case 'billing':
      if (b === 'statements') return { screen: 'Statements' };
      if (b === 'invoices') return { screen: 'Invoices' };
      return { screen: 'Plan' };
    case 'plan':
      return { screen: 'Plan' };
    case 'invoices':
      return { screen: 'Invoices' };
    case 'statements':
      return { screen: 'Statements' };
    case 'scanners':
      return { screen: 'ConnectedScanners' };
    default:
      return null;
  }
}
