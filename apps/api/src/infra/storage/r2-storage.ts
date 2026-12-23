/** Cloudflare R2 (S3-compatible) driver. All object logic lives in S3CompatibleStorage. */
import { S3Client } from '@aws-sdk/client-s3';
import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { S3CompatibleStorage } from './s3-compatible-storage';

@Injectable()
export class R2Storage extends S3CompatibleStorage {
  readonly provider = 'r2';
  protected readonly missingConfigHint = 'set R2_* env vars';

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {
    super();
  }

  isConfigured(): boolean {
    const c = this.config;
    return Boolean(
      (c.R2_ACCOUNT_ID || c.S3_ENDPOINT) &&
      c.R2_ACCESS_KEY_ID &&
      c.R2_SECRET_ACCESS_KEY &&
      c.R2_BUCKET,
    );
  }

  protected get bucket(): string {
    return this.config.R2_BUCKET as string;
  }

  protected createClient(): S3Client {
    const c = this.config;
    return new S3Client({
      region: c.S3_REGION ?? 'auto',
      endpoint: c.S3_ENDPOINT ?? `https://${c.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      forcePathStyle: Boolean(c.S3_ENDPOINT),
      credentials: {
        accessKeyId: c.R2_ACCESS_KEY_ID as string,
        secretAccessKey: c.R2_SECRET_ACCESS_KEY as string,
      },
    });
  }
}
