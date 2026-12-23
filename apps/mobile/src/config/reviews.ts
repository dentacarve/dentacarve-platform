import identity from '../../app.identity.json';

/**
 * Where "Rate DentaCarve" sends people. Placeholders until the store listings
 * and the Google Business Profile exist: set the App Store numeric id and the
 * Google review link here (then publish an OTA).
 *
 * No native in-app review prompt yet: the earlier app does not use an
 * in-app-review library, so there is nothing to reuse. Adding one
 * (expo-store-review) is a native dependency and needs a store build.
 */
export const reviewConfig = {
  /** App Store numeric app id (App Store Connect → App Information → Apple ID). */
  iosAppStoreId: '',
  androidPackage: identity.androidApplicationId,
  /** Google Business Profile "Ask for reviews" link (g.page/r/…/review). */
  googleReviewUrl: '',
};

export type ReviewConfig = typeof reviewConfig;

/**
 * Store page to open for a review. iOS goes straight to the "write a review"
 * sheet when the app id is known, else to an App Store search; Android opens
 * the Play listing over https (the Play Store app handles it).
 */
export function storeReviewUrl(os: string, cfg: ReviewConfig = reviewConfig): string {
  if (os === 'ios') {
    return cfg.iosAppStoreId
      ? `https://apps.apple.com/app/id${cfg.iosAppStoreId}?action=write-review`
      : 'https://apps.apple.com/search?term=DentaCarve';
  }
  return `https://play.google.com/store/apps/details?id=${encodeURIComponent(cfg.androidPackage)}&showAllReviews=true`;
}
