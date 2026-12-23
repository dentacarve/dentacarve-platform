import { type OtpChannelType } from '@dd/shared';
import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { DevOtpChannel } from './dev-otp.channel';
import { Msg91SmsChannel } from './msg91-sms.channel';
import { type OtpChannel } from './otp-channel';
import { ResendEmailChannel } from './resend-email.channel';
import { TestOtpChannel } from './test-otp.channel';

/**
 * Picks the delivery channel for an OTP type. In local dev (dev OTP on) the
 * dev channel is used whenever the real provider isn't configured (the earlier app rule:
 * `isDevOtpEnabled && !MSG91_AUTH_KEY`), so a fresh checkout can log in.
 */
@Injectable()
export class OtpChannelRegistry {
  private readonly devSms: DevOtpChannel;
  private readonly devEmail: DevOtpChannel;
  private readonly testSms: TestOtpChannel;
  private readonly testEmail: TestOtpChannel;

  constructor(
    @Inject(APP_CONFIG) config: AppConfig,
    private readonly sms: Msg91SmsChannel,
    private readonly email: ResendEmailChannel,
  ) {
    this.devSms = new DevOtpChannel('SMS', config.devOtpEnabled);
    this.devEmail = new DevOtpChannel('EMAIL', config.devOtpEnabled);
    this.testSms = new TestOtpChannel('SMS', config.testOtpOutbox);
    this.testEmail = new TestOtpChannel('EMAIL', config.testOtpOutbox);
  }

  forType(type: OtpChannelType): OtpChannel | null {
    const real: OtpChannel = type === 'SMS' ? this.sms : this.email;
    if (real.isConfigured()) return real;
    const dev = type === 'SMS' ? this.devSms : this.devEmail;
    if (dev.isConfigured()) return dev;
    const test = type === 'SMS' ? this.testSms : this.testEmail;
    return test.isConfigured() ? test : null;
  }

  status(): Record<OtpChannelType, string> {
    return {
      SMS: this.forType('SMS')?.provider ?? 'unavailable',
      EMAIL: this.forType('EMAIL')?.provider ?? 'unavailable',
    };
  }
}
