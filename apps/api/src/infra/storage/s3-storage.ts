/**
 * AWS S3 driver (the AWS migration target). Same code path as R2
 * (S3CompatibleStorage); differs only in how it is configured:
 *  - S3_BUCKET + AWS_REGION are required;
 *  - credentials come from the default AWS chain (the ECS task role in
 *    production — no keys in env). AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY
 *    are honoured by that chain for local tests only.
 *  - S3_ENDPOINT (optional) points at MinIO / LocalStack for local parity.
 * The bucket is private (Block Public Access + SSE), see infra/terraform.
 */
import { S3Client } from '@aws-sdk/client-s3';
import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { S3CompatibleStorage } from './s3-compatible-storage';

@Injectable()
export class S3Storage extends S3CompatibleStorage {
  readonly provider = 's3';
  protected readonly missingConfigHint = 'set S3_BUCKET and AWS_REGION';

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {
    super();
  }

  isConfigured(): boolean {
    return Boolean(this.config.S3_BUCKET && this.config.AWS_REGION);
  }

  protected get bucket(): string {
    return this.config.S3_BUCKET as string;
  }

  protected createClient(): S3Client {
    const c = this.config;
    return new S3Client({
      region: c.AWS_REGION,
      ...(c.S3_ENDPOINT ? { endpoint: c.S3_ENDPOINT, forcePathStyle: true } : {}),
    });
  }
}
