import identity from '../../app.identity.json';

/**
 * Store-required links (Privacy Policy, Terms, support, account deletion web
 * page). Built from app.identity.json → `domain` + `paths`, the same file the
 * native projects and fastlane read, so swapping the placeholder domain for the
 * real one is a single edit (then publish an OTA or rebuild).
 *
 * Bump CONSENT_VERSIONS when the documents change materially: the next
 * sign-up records the new version via POST /v1/me/consents.
 */
export function siteUrl(path: string, domain: string = identity.domain): string {
  const p = path.startsWith('/') ? path : `/${path}`;
  return `https://${domain.replace(/^https?:\/\//, '').replace(/\/+$/, '')}${p === '/' ? '' : p}`;
}

export const legal = {
  domain: identity.domain,
  privacyUrl: siteUrl(identity.paths.privacy),
  termsUrl: siteUrl(identity.paths.terms),
  supportUrl: siteUrl(identity.paths.support),
  accountDeletionUrl: siteUrl(identity.paths.accountDeletion),
  supportEmail: identity.supportEmail,
  privacyEmail: identity.privacyEmail,
} as const;

export const CONSENT_VERSIONS = {
  terms: '2026-12-01',
  privacy: '2026-12-01',
} as const;
