/**
 * Amazon SES (v2 API) sender for the AWS move. Credentials come from the
 * default AWS chain (ECS task role); only AWS_REGION + EMAIL_FROM are needed.
 * The sending domain must be verified in SES (DKIM) and the account moved out
 * of the SES sandbox before real customers are emailed (see docs/AWS-MIGRATION.md).
 */
import { SendEmailCommand, SESv2Client } from '@aws-sdk/client-sesv2';
import { type EmailMessage, type EmailSender } from './email-sender';

/** Only `send` is used, so tests can pass a fake. */
export type SesClientLike = Pick<SESv2Client, 'send'>;

export class SesEmailSender implements EmailSender {
  readonly provider = 'SES' as const;
  private readonly client: SesClientLike;

  constructor(
    private readonly opts: { region: string; from: string; replyTo?: string; configurationSet?: string },
    client?: SesClientLike,
  ) {
    this.client = client ?? new SESv2Client({ region: opts.region });
  }

  async send(msg: EmailMessage): Promise<{ id?: string }> {
    const out = await this.client.send(
      new SendEmailCommand({
        FromEmailAddress: this.opts.from,
        Destination: { ToAddresses: [msg.to] },
        ...(this.opts.replyTo ? { ReplyToAddresses: [this.opts.replyTo] } : {}),
        ConfigurationSetName: this.opts.configurationSet,
        Content: {
          Simple: {
            Subject: { Data: msg.subject, Charset: 'UTF-8' },
            Body: {
              Text: { Data: msg.text, Charset: 'UTF-8' },
              ...(msg.html ? { Html: { Data: msg.html, Charset: 'UTF-8' } } : {}),
            },
          },
        },
        // SES has no idempotency key; tag the message so duplicates are traceable.
        ...(msg.idempotencyKey
          ? {
              EmailTags: [
                {
                  Name: 'idempotency',
                  Value: msg.idempotencyKey.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 256),
                },
              ],
            }
          : {}),
      }),
    );
    return { id: out.MessageId };
  }
}
