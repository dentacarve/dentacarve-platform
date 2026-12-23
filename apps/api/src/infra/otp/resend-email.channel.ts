/** Email OTP via Resend (free tier 3k/month). No PHI in messages (FR-153). */
import { maskEmail } from '@dd/shared';
import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { logger } from '../../common/logger';
import { otpEmail } from './otp-email';
import {
  type OtpChannel,
  OtpDeliveryError,
  type OtpMessage,
  type OtpSendResult,
} from './otp-channel';

@Injectable()
export class ResendEmailChannel implements OtpChannel {
  readonly provider = 'RESEND' as const;
  readonly type = 'EMAIL' as const;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  isConfigured(): boolean {
    return Boolean(this.config.RESEND_API_KEY);
  }

  async send(msg: OtpMessage): Promise<OtpSendResult> {
    if (!this.isConfigured())
      throw new OtpDeliveryError('Resend is not configured', this.provider, false);
    const { subject, text, html } = otpEmail(msg.code, msg.expiresInMinutes, msg.locale);
    let res: Response;
    try {
      res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        signal: AbortSignal.timeout(8000),
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${this.config.RESEND_API_KEY}`,
          'idempotency-key': `otp-${msg.challengeId}`,
        },
        body: JSON.stringify({
          from: this.config.EMAIL_FROM,
          to: [msg.to],
          reply_to: this.config.EMAIL_REPLY_TO,
          subject,
          text,
          html,
        }),
      });
    } catch (e) {
      throw new OtpDeliveryError(
        `Resend request failed: ${(e as Error).name}`,
        this.provider,
        true,
      );
    }
    const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    logger().event(
      res.ok ? 'info' : 'warn',
      'resend send',
      { status: res.status, to: maskEmail(msg.to) },
      'ResendEmailChannel',
    );
    if (!res.ok)
      throw new OtpDeliveryError(
        `Resend rejected the send (${res.status})`,
        this.provider,
        res.status >= 500 || res.status === 429,
      );
    return { provider: this.provider, providerRef: data.id };
  }
}
