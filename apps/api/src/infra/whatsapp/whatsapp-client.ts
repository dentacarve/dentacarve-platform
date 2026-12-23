/**
 * WhatsApp seam (Phase 4): Meta WhatsApp Cloud API when WHATSAPP_ACCESS_TOKEN +
 * WHATSAPP_PHONE_NUMBER_ID are set, else a log-only client (local dev, tests)
 * — switching is env-only, like push and email.
 *
 * Outbound: approved TEMPLATE messages for notifications (business-initiated,
 * needs the user's opt-in) and free-form TEXT only as a reply inside the 24 h
 * customer-service window (our intake confirmations).
 * Inbound: webhook payloads are verified with X-Hub-Signature-256 (HMAC-SHA256
 * of the raw body with the app secret) and media is fetched by id with the
 * same token.
 */
import { createHmac } from 'node:crypto';
import { maskPhone } from '@dd/shared';
import { logger } from '../../common/logger';
import { safeEqualHex } from '../payments/razorpay.provider';

export interface WhatsAppSendResult {
  /** Meta message id (wamid…) or a log id. */
  id?: string;
}

export interface WhatsAppMedia {
  bytes: Buffer;
  mimeType: string;
  /** Meta's SHA-256 of the file (hex) when provided. */
  sha256?: string;
}

export interface WhatsAppClient {
  readonly provider: 'META' | 'LOG';
  /** E.164 recipient; params fill the template body {{1}}, {{2}}… in order. */
  sendTemplate(
    to: string,
    template: { name: string; language: string; bodyParams: string[] },
  ): Promise<WhatsAppSendResult>;
  /** Free-form text — only valid within 24 h of the user's last message. */
  sendText(to: string, body: string): Promise<WhatsAppSendResult>;
  /** Download an inbound media object (document / image) by Meta media id. */
  downloadMedia(mediaId: string, maxBytes: number): Promise<WhatsAppMedia>;
}

export const WHATSAPP_CLIENT = Symbol('WHATSAPP_CLIENT');

/** "sha256=<hex>" header check over the exact raw body. */
export function verifyWhatsAppSignature(
  rawBody: string | Buffer,
  header: string | undefined,
  appSecret: string | undefined,
): boolean {
  if (!header || !appSecret || !header.startsWith('sha256=')) return false;
  const expected = createHmac('sha256', appSecret).update(rawBody).digest('hex');
  return safeEqualHex(expected, header.slice('sha256='.length));
}

/** Meta sends "from" as digits without "+". */
export function waIdToE164(waId: string): string | null {
  const d = (waId ?? '').replace(/\D/g, '');
  return d.length >= 8 && d.length <= 15 ? `+${d}` : null;
}

export class MetaWhatsAppClient implements WhatsAppClient {
  readonly provider = 'META' as const;
  constructor(
    private readonly token: string,
    private readonly phoneNumberId: string,
    private readonly apiVersion: string,
  ) {}

  private get base(): string {
    return `https://graph.facebook.com/${this.apiVersion}`;
  }

  private async post(payload: Record<string, unknown>): Promise<WhatsAppSendResult> {
    const res = await fetch(`${this.base}/${encodeURIComponent(this.phoneNumberId)}/messages`, {
      method: 'POST',
      signal: AbortSignal.timeout(10_000),
      headers: { 'content-type': 'application/json', authorization: `Bearer ${this.token}` },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        ...payload,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      messages?: { id: string }[];
      error?: { message?: string; code?: number };
    };
    if (!res.ok)
      throw new Error(
        `WhatsApp send failed (${res.status}${data.error?.code ? ` / ${data.error.code}` : ''})`,
      );
    return { id: data.messages?.[0]?.id };
  }

  sendTemplate(
    to: string,
    t: { name: string; language: string; bodyParams: string[] },
  ): Promise<WhatsAppSendResult> {
    return this.post({
      to: to.replace(/^\+/, ''),
      type: 'template',
      template: {
        name: t.name,
        language: { code: t.language },
        components: t.bodyParams.length
          ? [
              {
                type: 'body',
                parameters: t.bodyParams.map((text) => ({
                  type: 'text',
                  text: text.slice(0, 1000),
                })),
              },
            ]
          : [],
      },
    });
  }

  sendText(to: string, body: string): Promise<WhatsAppSendResult> {
    return this.post({
      to: to.replace(/^\+/, ''),
      type: 'text',
      text: { preview_url: true, body: body.slice(0, 4096) },
    });
  }

  async downloadMedia(mediaId: string, maxBytes: number): Promise<WhatsAppMedia> {
    const auth = { authorization: `Bearer ${this.token}` };
    const metaRes = await fetch(`${this.base}/${encodeURIComponent(mediaId)}`, {
      signal: AbortSignal.timeout(10_000),
      headers: auth,
    });
    if (!metaRes.ok) throw new Error(`WhatsApp media lookup failed (${metaRes.status})`);
    const meta = (await metaRes.json()) as {
      url: string;
      mime_type: string;
      sha256?: string;
      file_size?: number;
    };
    if (meta.file_size && meta.file_size > maxBytes) throw new Error('Media is too large');
    // Media URLs are only served to the same bearer token; host is Meta's lookaside CDN.
    if (!/^https:\/\/[^/]+\.(fbsbx|facebook|whatsapp)\.(com|net)\//.test(meta.url))
      throw new Error('Unexpected media host');
    const res = await fetch(meta.url, { signal: AbortSignal.timeout(120_000), headers: auth });
    if (!res.ok) throw new Error(`WhatsApp media download failed (${res.status})`);
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length > maxBytes) throw new Error('Media is too large');
    return { bytes, mimeType: meta.mime_type, sha256: meta.sha256 };
  }
}

/**
 * Local development / tests: logs instead of sending. Media for simulated
 * inbound messages is stashed in memory (dev simulator endpoint, tests).
 */
export class LogWhatsAppClient implements WhatsAppClient {
  readonly provider = 'LOG' as const;
  /** Every message "sent", newest last (tests read this). */
  readonly sent: { to: string; kind: 'template' | 'text'; name?: string; body: string }[] = [];
  private readonly media = new Map<string, WhatsAppMedia>();
  private n = 0;

  stashMedia(mediaId: string, media: WhatsAppMedia): void {
    this.media.set(mediaId, media);
  }

  async sendTemplate(
    to: string,
    t: { name: string; language: string; bodyParams: string[] },
  ): Promise<WhatsAppSendResult> {
    const body = `${t.name}(${t.bodyParams.join(' | ')})`;
    this.sent.push({ to, kind: 'template', name: t.name, body });
    if (this.sent.length > 500) this.sent.shift();
    logger().event(
      'info',
      `[WHATSAPP log-only] template to ${maskPhone(to)}: ${body}`,
      {},
      'WhatsApp',
    );
    return { id: `log_wamid_${++this.n}` };
  }

  async sendText(to: string, body: string): Promise<WhatsAppSendResult> {
    this.sent.push({ to, kind: 'text', body });
    if (this.sent.length > 500) this.sent.shift();
    logger().event('info', `[WHATSAPP log-only] text to ${maskPhone(to)}: ${body}`, {}, 'WhatsApp');
    return { id: `log_wamid_${++this.n}` };
  }

  async downloadMedia(mediaId: string, maxBytes: number): Promise<WhatsAppMedia> {
    const m = this.media.get(mediaId);
    if (!m) throw new Error('Unknown media (log-only WhatsApp)');
    if (m.bytes.length > maxBytes) throw new Error('Media is too large');
    this.media.delete(mediaId);
    return m;
  }
}
