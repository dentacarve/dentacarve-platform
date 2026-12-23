/**
 * Web ↔ app deep links. The app's routes mirror the portal's, so
 * `/app/cases/123` here opens as `dentaforge://app/cases/123` in the app
 * (apps/mobile/src/lib/deepLinks.ts).
 */
export const APP_SCHEME = 'dentaforge';

/** Portal paths that have a matching app screen. */
const APP_PATH =
  /^\/app(\/(cases(\/[A-Za-z0-9_-]{1,64}(\/(review|pay))?)?|alerts|account|new|billing(\/statements)?|scanners|payments\/[A-Za-z0-9_-]{1,64}))?\/?$/;

/** The app link for a portal path, or null if the app has no such screen. */
export function appLinkFor(pathname: string): string | null {
  if (!APP_PATH.test(pathname)) return null;
  return `${APP_SCHEME}:/${pathname.replace(/\/$/, '')}`;
}

export type MobileOs = 'ios' | 'android' | null;

export function mobileOs(userAgent: string): MobileOs {
  if (/android/i.test(userAgent)) return 'android';
  if (/iphone|ipad|ipod/i.test(userAgent)) return 'ios';
  return null;
}

/** apple-app-site-association body (Universal Links); null until configured. */
export function appleAppSiteAssociation(env: { APPLE_TEAM_ID?: string; IOS_BUNDLE_ID?: string }) {
  if (!env.APPLE_TEAM_ID) return null;
  const appID = `${env.APPLE_TEAM_ID}.${env.IOS_BUNDLE_ID || 'com.dentacarve.app'}`;
  return {
    applinks: { details: [{ appIDs: [appID], components: [{ '/': '/app/*' }, { '/': '/app' }] }] },
  };
}

/** assetlinks.json body (Android App Links); null until configured. */
export function androidAssetLinks(env: { ANDROID_PACKAGE?: string; ANDROID_CERT_SHA256?: string }) {
  const fingerprints = (env.ANDROID_CERT_SHA256 ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!fingerprints.length) return null;
  return [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: env.ANDROID_PACKAGE || 'com.dentacarve.app',
        sha256_cert_fingerprints: fingerprints,
      },
    },
  ];
}
