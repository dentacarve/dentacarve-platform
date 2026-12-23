/**
 * Automated-test OTP channel: keeps the last messages in memory so e2e tests
 * can read the code exactly as a user would receive it. Only constructed as
 * enabled when NODE_ENV=test (env.testOtpOutbox); refuses to send otherwise.
 */
import { type OtpChannelType } from '@dd/shared';
import {
  type OtpChannel,
  OtpDeliveryError,
  type OtpMessage,
  type OtpSendResult,
} from './otp-channel';

const outbox: OtpMessage[] = [];

/** Latest OTP message sent to `to` (tests only). */
export function lastTestOtp(to: string): OtpMessage | undefined {
  for (let i = outbox.length - 1; i >= 0; i--) if (outbox[i]!.to === to) return outbox[i];
  return undefined;
}

export class TestOtpChannel implements OtpChannel {
  readonly provider = 'TEST' as const;
  constructor(
    readonly type: OtpChannelType,
    private readonly enabled: boolean,
  ) {}
  isConfigured(): boolean {
    return this.enabled && process.env.NODE_ENV === 'test';
  }
  async send(msg: OtpMessage): Promise<OtpSendResult> {
    if (!this.isConfigured())
      throw new OtpDeliveryError('Test OTP outbox is disabled', this.provider, false);
    outbox.push(msg);
    if (outbox.length > 500) outbox.splice(0, outbox.length - 500);
    return { provider: this.provider, providerRef: `test-${msg.challengeId}` };
  }
}
