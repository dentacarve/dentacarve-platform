import { logger } from '../../common/logger';
import { type PushMessage, type PushSender, type PushTokenResult } from './push-sender';

/** Local development: log the push instead of sending (no Firebase creds). */
export class LogPushSender implements PushSender {
  readonly provider = 'LOG' as const;
  async send(tokens: string[], msg: PushMessage): Promise<PushTokenResult[]> {
    logger().event(
      'info',
      `[PUSH log-only] to ${tokens.length} device(s): ${msg.title} — ${msg.body}`,
      { data: msg.data, imageUrl: msg.imageUrl, tokens: tokens.map((t) => `${t.slice(0, 10)}…`) },
      'Push',
    );
    return tokens.map((token) => ({ token, ok: true, dead: false }));
  }
}
