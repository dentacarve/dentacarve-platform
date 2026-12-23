import { Linking, PermissionsAndroid, Platform } from 'react-native';
import { getApps } from '@react-native-firebase/app';
import {
  AuthorizationStatus,
  type FirebaseMessagingTypes,
  getInitialNotification,
  getMessaging,
  getToken,
  onMessage,
  onNotificationOpenedApp,
  onTokenRefresh,
  requestPermission as requestMessagingPermission,
  setBackgroundMessageHandler,
} from '@react-native-firebase/messaging';
import { api, isApiError } from './api';
import { appVersionHeader } from './appInfo';
import { legal } from '../config/legal';
import { navigationRef } from '../navigation/navigationRef';
import { devSettings } from './devSettings';
import { pushLinkAction } from './pushLink';

/**
 * Push notifications — adapted from the earlier app src/lib/push.ts.
 *
 *   enablePushAfterLogin()     permission → FCM token → POST /v1/me/push-devices,
 *                              re-register on token rotation
 *   disablePushBeforeLogout()  DELETE the device so a shared phone stops getting
 *                              the previous owner's pushes
 *   installPushTapHandlers()   cold-start + background tap → navigate
 *   installForegroundMessageHandler()  in-app banner while the app is open
 *   handlePushTap()            admin broadcasts: report the open (campaign
 *                              analytics) and follow data.url, if any
 *
 * DentaCarve change: every entry point is a NO-OP until Firebase is configured
 * (no android/app/google-services.json / ios/DentaCarve/GoogleService-Info.plist
 * yet — see docs/PUSH.md). The native side skips FirebaseApp.configure() and
 * the google-services Gradle plugin when the files are absent, so the app
 * builds and runs; here `getApps().length === 0` short-circuits.
 */

export interface PushTapPayload {
  eventCode: string;
  caseId?: string;
  /** Admin broadcast id (POST /v1/me/push-opens on tap). */
  campaignId?: string;
  /** Broadcast destination: app path, dentacarve:// link or https page. */
  link?: string;
  raw: Record<string, string>;
}

let unsubscribeTokenRefresh: (() => void) | null = null;
let cachedToken: string | null = null;

export function isPushConfigured(): boolean {
  try {
    return getApps().length > 0;
  } catch {
    return false;
  }
}

async function requestPermission(): Promise<boolean> {
  if (Platform.OS === 'ios') {
    const status = await requestMessagingPermission(getMessaging());
    return status === AuthorizationStatus.AUTHORIZED || status === AuthorizationStatus.PROVISIONAL;
  }
  if (Platform.OS === 'android') {
    const permission = (
      PermissionsAndroid.PERMISSIONS as unknown as { POST_NOTIFICATIONS?: string }
    ).POST_NOTIFICATIONS;
    if (!permission || Number(Platform.Version) < 33) return true;
    const result = await PermissionsAndroid.request(
      permission as Parameters<typeof PermissionsAndroid.request>[0],
    );
    return result === PermissionsAndroid.RESULTS.GRANTED;
  }
  return false;
}

async function registerToken(token: string): Promise<void> {
  await api().me.registerPushDevice({
    token,
    platform: Platform.OS === 'ios' ? 'ios' : 'android',
    appVersion: appVersionHeader(),
  });
  cachedToken = token;
}

export async function enablePushAfterLogin(): Promise<void> {
  if (!isPushConfigured() || devSettings.isMock()) return;
  try {
    if (!(await requestPermission())) return;
    const token = await getToken(getMessaging());
    if (token) await registerToken(token);
    unsubscribeTokenRefresh?.();
    unsubscribeTokenRefresh = onTokenRefresh(getMessaging(), async (next) => {
      try {
        await registerToken(next);
      } catch (err) {
        console.warn('[push] token refresh registration failed:', err);
      }
    });
  } catch (err) {
    if (isApiError(err) && err.status === 401) return;
    console.warn('[push] enablePushAfterLogin failed:', err);
  }
}

export async function disablePushBeforeLogout(): Promise<void> {
  unsubscribeTokenRefresh?.();
  unsubscribeTokenRefresh = null;
  if (!isPushConfigured() || devSettings.isMock()) return;
  const token = cachedToken ?? (await getToken(getMessaging()).catch(() => null));
  cachedToken = null;
  if (!token) return;
  try {
    await api().me.unregisterPushDevice(token);
  } catch (err) {
    // Best effort — the server prunes dead tokens when FCM reports them.
    console.warn('[push] disablePushBeforeLogout failed:', err);
  }
}

function parse(msg: FirebaseMessagingTypes.RemoteMessage | null): PushTapPayload | null {
  if (!msg?.data) return null;
  const data = msg.data as Record<string, string>;
  const eventCode = data.eventCode ?? data.kind;
  if (!eventCode) return null;
  return {
    eventCode,
    caseId: data.caseId,
    campaignId: data.campaignId,
    link: data.url,
    raw: data,
  };
}

const reportedOpens = new Set<string>();

/** Best effort: one receipt per campaign per app session (the server de-duplicates too). */
async function reportOpen(campaignId: string): Promise<void> {
  if (reportedOpens.has(campaignId) || devSettings.isMock()) return;
  reportedOpens.add(campaignId);
  try {
    await api().http.request('POST', '/v1/me/push-opens', { body: { campaignId } });
  } catch {
    // Older API / offline: the opened count is analytics only.
  }
}

/**
 * Call first from the tap router. Records broadcast opens and follows the
 * broadcast's link. Returns true when it navigated (or opened the browser), so
 * the caller skips its default case / Alerts routing.
 */
export function handlePushTap(p: PushTapPayload): boolean {
  if (p.campaignId) void reportOpen(p.campaignId);
  const action = pushLinkAction(p.link, [legal.domain, `app.${legal.domain}`]);
  if (!action) return false;
  if (action.type === 'browser') {
    void Linking.openURL(action.url);
    return true;
  }
  if (!navigationRef.isReady()) return false;
  const t = action.target;
  (navigationRef.navigate as (screen: string, params?: object) => void)(
    t.screen,
    'params' in t ? t.params : undefined,
  );
  return true;
}

export function installPushTapHandlers(onTap: (p: PushTapPayload) => void): () => void {
  if (!isPushConfigured()) return () => undefined;
  getInitialNotification(getMessaging())
    .then((m) => {
      const p = parse(m);
      if (p) onTap(p);
    })
    .catch(() => undefined);
  return onNotificationOpenedApp(getMessaging(), (m) => {
    const p = parse(m);
    if (p) onTap(p);
  });
}

export interface ForegroundPush {
  title: string;
  body: string;
  tap: PushTapPayload | null;
}

export function installForegroundMessageHandler(
  onForeground: (m: ForegroundPush) => void,
): () => void {
  if (!isPushConfigured()) return () => undefined;
  return onMessage(getMessaging(), (msg) => {
    const data = (msg.data ?? {}) as Record<string, string>;
    const title = msg.notification?.title ?? data.title ?? '';
    const body = msg.notification?.body ?? data.body ?? '';
    if (!title && !body) return;
    onForeground({ title, body, tap: parse(msg) });
  });
}

/** Called from index.js. RN-Firebase requires a top-level background handler. */
export function installBackgroundPushHandler(): void {
  if (!isPushConfigured()) return;
  setBackgroundMessageHandler(getMessaging(), async () => undefined);
}
