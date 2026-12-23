import { Global, Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { FcmPushSender } from './fcm-push.sender';
import { LogPushSender } from './log-push.sender';
import { PUSH_SENDER, type PushSender } from './push-sender';

@Global()
@Module({
  providers: [
    {
      provide: PUSH_SENDER,
      inject: [APP_CONFIG],
      useFactory: (c: AppConfig): PushSender =>
        c.FIREBASE_SERVICE_ACCOUNT_JSON
          ? new FcmPushSender(c.FIREBASE_SERVICE_ACCOUNT_JSON)
          : new LogPushSender(),
    },
  ],
  exports: [PUSH_SENDER],
})
export class PushModule {}
