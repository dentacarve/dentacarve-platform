/**
 * Push seam. FCM HTTP v1 when FIREBASE_SERVICE_ACCOUNT_JSON is set, else a
 * log-only sender (local dev) — switching is env-only. Pattern from the earlier app
 * lib/push.ts: lazy init so missing creds never crash boot; dead tokens
 * (UNREGISTERED / invalid) are reported so callers prune them; string-only
 * `data` block for tap routing.
 */
export interface PushMessage {
  title: string;
  body: string;
  /** FCM data values must be strings. */
  data: Record<string, string>;
  /** Optional https image (FCM notification.image; iOS shows it via mutable-content). */
  imageUrl?: string;
}

export interface PushTokenResult {
  token: string;
  ok: boolean;
  /** Token is gone for good (uninstalled / rotated) — delete the device row. */
  dead: boolean;
  error?: string;
}

export interface PushSender {
  readonly provider: 'FCM' | 'LOG';
  send(tokens: string[], msg: PushMessage): Promise<PushTokenResult[]>;
}

export const PUSH_SENDER = Symbol('PUSH_SENDER');
