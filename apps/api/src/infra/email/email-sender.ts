/**
 * Transactional email seam: Resend when RESEND_API_KEY is set, Amazon SES when
 * EMAIL_PROVIDER=ses (ses-email-sender.ts), else log-only (local dev). No PHI
 * in messages (FR-153) — callers pass case IDs only.
 */
import { maskEmail } from '@dd/shared';
import { logger } from '../../common/logger';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
  idempotencyKey?: string;
}

export interface EmailSender {
  readonly provider: 'RESEND' | 'SES' | 'LOG';
  send(msg: EmailMessage): Promise<{ id?: string }>;
}

export const EMAIL_SENDER = Symbol('EMAIL_SENDER');

export class LogEmailSender implements EmailSender {
  readonly provider = 'LOG' as const;
  async send(msg: EmailMessage): Promise<{ id?: string }> {
    logger().event(
      'info',
      `[EMAIL log-only] to ${maskEmail(msg.to)}: ${msg.subject}`,
      { text: msg.text },
      'Email',
    );
    return {};
  }
}

export class ResendEmailSender implements EmailSender {
  readonly provider = 'RESEND' as const;
  constructor(
    private readonly apiKey: string,
    private readonly from: string,
    private readonly replyTo?: string,
  ) {}
  async send(msg: EmailMessage): Promise<{ id?: string }> {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      signal: AbortSignal.timeout(8000),
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${this.apiKey}`,
        ...(msg.idempotencyKey ? { 'idempotency-key': msg.idempotencyKey } : {}),
      },
      body: JSON.stringify({
        from: this.from,
        to: [msg.to],
        reply_to: this.replyTo,
        subject: msg.subject,
        text: msg.text,
        html: msg.html,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { id?: string };
    if (!res.ok) throw new Error(`Resend rejected the send (${res.status})`);
    return { id: data.id };
  }
}
