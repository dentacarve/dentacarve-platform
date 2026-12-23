import identity from '../../../mobile/app.identity.json';

/**
 * Brand, domain and contact details for the public site, in one place.
 *
 * The app identity file (apps/mobile/app.identity.json) is the single source
 * for the brand name and contact mailboxes across mobile and web; env vars win
 * where set so a preview deployment or a rename needs no code change. Never
 * type the brand or the domain into copy, metadata or JSON-LD: import SITE.
 * (the earlier app lesson, lib/site.ts: the origin written out in a dozen places is what
 * broke App Links verification.)
 */
const env = (v: string | undefined) => (v && v.trim() ? v.trim() : undefined);

const url = (env(process.env.NEXT_PUBLIC_SITE_URL) ?? `https://${identity.domain}`).replace(
  /\/+$/,
  '',
);

export const SITE = {
  name: env(process.env.NEXT_PUBLIC_SITE_NAME) ?? identity.displayName,
  /** Canonical origin, no trailing slash. */
  url,
  host: new URL(url).host,
  supportEmail: env(process.env.NEXT_PUBLIC_SUPPORT_EMAIL) ?? identity.supportEmail,
  privacyEmail: env(process.env.NEXT_PUBLIC_PRIVACY_EMAIL) ?? identity.privacyEmail,
  /** Our own pages: footer links and `sameAs` in the search data. */
  social: [
    { name: 'Instagram', url: 'https://www.instagram.com/dentacarve/' },
    { name: 'Facebook', url: 'https://www.facebook.com/dentacarve' },
    { name: 'LinkedIn', url: 'https://www.linkedin.com/company/dentacarve' },
    { name: 'YouTube', url: 'https://www.youtube.com/@DentaCarve' },
    { name: 'X', url: 'https://x.com/dentacarve' },
  ],
  /** Short category line used in titles and the OG image. */
  category: 'Remote dental CAD design',
  tagline: 'Scan in. Print-ready design out.',
  /** Primary market first; content is English for India and international readers. */
  locale: 'en_IN',
  /** Country where the design team works (used in copy and JSON-LD `areaServed` notes). */
  basedIn: 'India',
} as const;

/** Absolute URL for a site path ("/pricing" → "https://…/pricing"). */
export function absoluteUrl(path = '/'): string {
  if (/^https?:\/\//.test(path)) return path;
  return (
    `${SITE.url}${path.startsWith('/') ? path : `/${path}`}`.replace(/(?<!:)\/+$/, '') || SITE.url
  );
}
