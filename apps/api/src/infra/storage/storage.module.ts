import { Global, Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { LocalStorage } from './local-storage';
import { LocalStorageController } from './local-storage.controller';
import { R2Storage } from './r2-storage';
import { S3Storage } from './s3-storage';
import { STORAGE, type Storage } from './storage';

export type StorageDriver = 'r2' | 's3' | 'local';

/**
 * Storage driver by env only: STORAGE_DRIVER=r2|s3|local, or automatically R2
 * when R2_* keys are present (else S3 when S3_BUCKET is set), else local
 * (non-production).
 */
export function pickDriver(
  c: AppConfig,
  r2: Pick<R2Storage, 'isConfigured'>,
  s3?: Pick<S3Storage, 'isConfigured'>,
): StorageDriver {
  if (c.STORAGE_DRIVER) return c.STORAGE_DRIVER;
  if (r2.isConfigured()) return 'r2';
  if (s3?.isConfigured()) return 's3';
  if (c.isProduction) return 'r2';
  return 'local';
}

@Global()
@Module({
  controllers: [LocalStorageController],
  providers: [
    R2Storage,
    S3Storage,
    {
      provide: STORAGE,
      inject: [APP_CONFIG, R2Storage, S3Storage],
      useFactory: (c: AppConfig, r2: R2Storage, s3: S3Storage): Storage => {
        const driver = pickDriver(c, r2, s3);
        if (driver === 'r2') return r2;
        if (driver === 's3') return s3;
        return new LocalStorage({
          rootDir: c.LOCAL_STORAGE_DIR,
          secret: c.FILE_URL_SECRET,
          publicBaseUrl: c.PUBLIC_API_URL,
          fallbackBaseUrl: `http://localhost:${c.PORT}`,
        });
      },
    },
  ],
  exports: [STORAGE],
})
export class StorageModule {}
