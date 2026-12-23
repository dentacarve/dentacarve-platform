import { Platform } from 'react-native';
import { API_BASE_URL_OVERRIDE, GIT_BRANCH, MOCK_MODE_DEFAULT } from './build-config.generated';
import { normalizeBaseUrl } from './url';

export { normalizeBaseUrl };

/**
 * API base URL. @dd/api-client paths already start with /v1, so the base is
 * the origin only; a trailing /v1 in an override is stripped.
 *
 *   override (DF_API_URL / EXPO_PUBLIC_API_URL at bundle time, or the in-app
 *   dev setting)  →  wins
 *   __DEV__ iOS simulator  → http://localhost:4000
 *   __DEV__ Android emulator → http://10.0.2.2:4000 (host loopback)
 *   release from `main` → production; anything else → staging (the earlier app rule:
 *   an unrecognised build can never write to production).
 */
const PROD_API_URL = 'https://api.dentacarve.com';
const STAGING_API_URL = 'https://staging-api.dentacarve.com';
const LOCAL_API_URL = Platform.OS === 'android' ? 'http://10.0.2.2:4000' : 'http://localhost:4000';

const envOverride =
  (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_API_URL) || API_BASE_URL_OVERRIDE;
const envMock =
  (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_MOCK === '1') || MOCK_MODE_DEFAULT;

export const defaultApiBaseUrl = normalizeBaseUrl(
  envOverride || (__DEV__ ? LOCAL_API_URL : GIT_BRANCH === 'main' ? PROD_API_URL : STAGING_API_URL),
);

export const env = {
  gitBranch: GIT_BRANCH,
  isDev: __DEV__,
  /** Bundle-time default; the runtime value lives in lib/devSettings (togglable in-app). */
  mockModeDefault: envMock,
  defaultApiBaseUrl,
  brandName: 'DentaCarve',
  tagline: 'Carved by experts. Delivered in hours.',
} as const;
