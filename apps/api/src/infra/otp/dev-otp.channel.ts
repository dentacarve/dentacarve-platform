/**
 * Dev OTP: writes the code to the API log instead of sending it.
 * Enabled ONLY when NODE_ENV=development AND ENABLE_DEV_OTP=true (same
 * double gate as the earlier app lib/otp.ts). The env schema also refuses
 * ENABLE_DEV_OTP in production, and this class refuses to send otherwise.
 * There is no fixed "123456": the real server-generated code is
 * printed, so the verify path is exercised exactly as in production.
 */
import { type OtpChannelType } from '@dd/shared';
import { logger } from '../../common/logger';
import {
  type OtpChannel,
  OtpDeliveryError,
  type OtpMessage,
  type OtpSendResult,
} from './otp-channel';

export class DevOtpChannel implements OtpChannel {
  readonly provider = 'DEV' as const;

  constructor(
    readonly type: OtpChannelType,
    private readonly enabled: boolean,
  ) {}

  isConfigured(): boolean {
    return this.enabled && process.env.NODE_ENV === 'development';
  }

  async send(msg: OtpMessage): Promise<OtpSendResult> {
    if (!this.isConfigured())
      throw new OtpDeliveryError('Dev OTP is disabled', this.provider, false);
    logger().event(
      'warn',
      `[DEV OTP] ${this.type} to ${msg.to}: ${msg.code} (purpose ${msg.purpose}, expires in ${msg.expiresInMinutes} min)`,
      {},
      'DevOtpChannel',
    );
    return { provider: this.provider, providerRef: `dev-${msg.challengeId}` };
  }
}
