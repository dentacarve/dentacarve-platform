import { Global, Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { EMAIL_SENDER, type EmailSender, LogEmailSender, ResendEmailSender } from './email-sender';
import { SesEmailSender } from './ses-email-sender';

/** EMAIL_PROVIDER=resend|ses|log; unset: resend when RESEND_API_KEY is set, else log. */
export function createEmailSender(c: AppConfig): EmailSender {
  const provider = c.EMAIL_PROVIDER ?? (c.RESEND_API_KEY ? 'resend' : 'log');
  if (provider === 'ses' && c.AWS_REGION)
    return new SesEmailSender({
      region: c.AWS_REGION,
      from: c.EMAIL_FROM,
      replyTo: c.EMAIL_REPLY_TO,
      configurationSet: c.SES_CONFIGURATION_SET,
    });
  if (provider === 'resend' && c.RESEND_API_KEY)
    return new ResendEmailSender(c.RESEND_API_KEY, c.EMAIL_FROM, c.EMAIL_REPLY_TO);
  return new LogEmailSender();
}

@Global()
@Module({
  providers: [{ provide: EMAIL_SENDER, inject: [APP_CONFIG], useFactory: createEmailSender }],
  exports: [EMAIL_SENDER],
})
export class EmailModule {}
