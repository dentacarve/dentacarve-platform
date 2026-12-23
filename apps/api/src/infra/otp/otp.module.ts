import { Global, Module } from '@nestjs/common';
import { Msg91SmsChannel } from './msg91-sms.channel';
import { OtpChannelRegistry } from './otp-channel.registry';
import { ResendEmailChannel } from './resend-email.channel';

@Global()
@Module({
  providers: [Msg91SmsChannel, ResendEmailChannel, OtpChannelRegistry],
  exports: [OtpChannelRegistry],
})
export class OtpModule {}
