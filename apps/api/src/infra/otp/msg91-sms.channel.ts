/**
 * MSG91 SMS OTP (India). Edge cases carried over from the earlier app
 * lib/otp.ts + lib/phone.ts:
 *  - mobile must be digits WITH country code ("919876543210"); a bare
 *    10-digit number is parsed by MSG91 as a different country (DLT block);
 *  - 5 s timeout (AbortSignal.timeout) so a slow gateway can't hang login;
 *  - log only the response `type` — the full body can echo the phone number.
 * Change from the earlier app: we pass OUR server-generated code (`otp`) and verify it
 * ourselves, instead of letting MSG91 generate + verify.
 */
import { e164ToMsg91 } from '@dd/shared';
import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { logger } from '../../common/logger';
import {
  type OtpChannel,
  OtpDeliveryError,
  type OtpMessage,
  type OtpSendResult,
} from './otp-channel';

@Injectable()
export class Msg91SmsChannel implements OtpChannel {
  readonly provider = 'MSG91' as const;
  readonly type = 'SMS' as const;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  isConfigured(): boolean {
    return Boolean(this.config.MSG91_AUTH_KEY && this.config.MSG91_OTP_TEMPLATE_ID);
  }

  async send(msg: OtpMessage): Promise<OtpSendResult> {
    if (!this.isConfigured())
      throw new OtpDeliveryError('MSG91 is not configured', this.provider, false);
    let res: Response;
    try {
      res = await fetch('https://control.msg91.com/api/v5/otp', {
        method: 'POST',
        signal: AbortSignal.timeout(5000),
        headers: {
          'content-type': 'application/json',
          authkey: this.config.MSG91_AUTH_KEY as string,
        },
        body: JSON.stringify({
          template_id: this.config.MSG91_OTP_TEMPLATE_ID,
          mobile: e164ToMsg91(msg.to),
          otp: msg.code,
          otp_expiry: msg.expiresInMinutes,
        }),
      });
    } catch (e) {
      throw new OtpDeliveryError(`MSG91 request failed: ${(e as Error).name}`, this.provider, true);
    }
    const data = (await res.json().catch(() => ({}))) as {
      type?: string;
      request_id?: string;
      message?: string;
    };
    logger().event(
      'info',
      'msg91 send',
      { status: res.status, type: data.type ?? 'unknown' },
      'Msg91SmsChannel',
    );
    if (res.ok && (data.type === 'success' || data.type === 'otp_sent')) {
      return { provider: this.provider, providerRef: data.request_id ?? data.message };
    }
    throw new OtpDeliveryError(
      `MSG91 rejected the send (${data.type ?? res.status})`,
      this.provider,
      res.status >= 500,
    );
  }
}
