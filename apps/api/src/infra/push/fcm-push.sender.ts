/**
 * FCM HTTP v1 sender using only node:crypto (no firebase-admin bundle):
 * service-account JWT (RS256) -> OAuth access token (cached) -> messages:send.
 * Edge cases from the earlier app lib/push.ts: dead-token codes are surfaced for pruning,
 * high Android priority + default APNs sound, never throws for one bad token.
 */
import { createSign } from 'node:crypto';
import { logger } from '../../common/logger';
import { type PushMessage, type PushSender, type PushTokenResult } from './push-sender';

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
  token_uri?: string;
}

const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const CONCURRENCY = 10;

export class FcmPushSender implements PushSender {
  readonly provider = 'FCM' as const;
  private sa: ServiceAccount | null = null;
  private token: { value: string; exp: number } | null = null;

  constructor(private readonly json: string) {}

  private account(): ServiceAccount {
    if (this.sa) return this.sa;
    const parsed = JSON.parse(this.json) as ServiceAccount;
    if (!parsed.project_id || !parsed.client_email || !parsed.private_key)
      throw new Error(
        'FIREBASE_SERVICE_ACCOUNT_JSON is missing project_id/client_email/private_key',
      );
    this.sa = { ...parsed, private_key: parsed.private_key.replace(/\\n/g, '\n') };
    return this.sa;
  }

  private async accessToken(): Promise<string> {
    if (this.token && this.token.exp > Date.now() + 60_000) return this.token.value;
    const sa = this.account();
    const aud = sa.token_uri ?? 'https://oauth2.googleapis.com/token';
    const now = Math.floor(Date.now() / 1000);
    const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const unsigned = `${enc({ alg: 'RS256', typ: 'JWT' })}.${enc({ iss: sa.client_email, scope: SCOPE, aud, iat: now, exp: now + 3600 })}`;
    const sig = createSign('RSA-SHA256')
      .update(unsigned)
      .sign(sa.private_key)
      .toString('base64url');
    const res = await fetch(aud, {
      method: 'POST',
      signal: AbortSignal.timeout(8000),
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: `${unsigned}.${sig}`,
      }),
    });
    if (!res.ok) throw new Error(`FCM OAuth failed (${res.status})`);
    const data = (await res.json()) as { access_token: string; expires_in: number };
    this.token = { value: data.access_token, exp: Date.now() + data.expires_in * 1000 };
    return data.access_token;
  }

  private async sendOne(token: string, msg: PushMessage, bearer: string): Promise<PushTokenResult> {
    try {
      const res = await fetch(
        `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(this.account().project_id)}/messages:send`,
        {
          method: 'POST',
          signal: AbortSignal.timeout(8000),
          headers: { 'content-type': 'application/json', authorization: `Bearer ${bearer}` },
          body: JSON.stringify({
            message: {
              token,
              notification: {
                title: msg.title,
                body: msg.body,
                ...(msg.imageUrl ? { image: msg.imageUrl } : {}),
              },
              data: msg.data,
              android: { priority: 'HIGH', notification: { sound: 'default' } },
              apns: {
                payload: {
                  aps: {
                    sound: 'default',
                    'content-available': 1,
                    ...(msg.imageUrl ? { 'mutable-content': 1 } : {}),
                  },
                },
                ...(msg.imageUrl ? { fcm_options: { image: msg.imageUrl } } : {}),
              },
            },
          }),
        },
      );
      if (res.ok) return { token, ok: true, dead: false };
      const body = (await res.json().catch(() => ({}))) as {
        error?: { status?: string; details?: { errorCode?: string }[] };
      };
      const code =
        body.error?.details?.find((d) => d.errorCode)?.errorCode ??
        body.error?.status ??
        String(res.status);
      const dead = code === 'UNREGISTERED' || (code === 'INVALID_ARGUMENT' && res.status === 400);
      return { token, ok: false, dead, error: code };
    } catch (e) {
      return { token, ok: false, dead: false, error: (e as Error).name };
    }
  }

  async send(tokens: string[], msg: PushMessage): Promise<PushTokenResult[]> {
    if (tokens.length === 0) return [];
    let bearer: string;
    try {
      bearer = await this.accessToken();
    } catch (e) {
      logger().event(
        'warn',
        'FCM not available — skipping push',
        { error: (e as Error).message },
        'Push',
      );
      return tokens.map((token) => ({ token, ok: false, dead: false, error: 'NOT_CONFIGURED' }));
    }
    const out: PushTokenResult[] = [];
    for (let i = 0; i < tokens.length; i += CONCURRENCY) {
      out.push(
        ...(await Promise.all(
          tokens.slice(i, i + CONCURRENCY).map((t) => this.sendOne(t, msg, bearer)),
        )),
      );
    }
    return out;
  }
}
