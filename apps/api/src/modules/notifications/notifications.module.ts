import { Global, Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller';
import { NotificationPreferencesService } from './notification-preferences.service';
import { PushAdminController, PushOpenController } from './push-broadcast.controller';
import { PushBroadcastService } from './push-broadcast.service';
import { NotificationsService } from './notifications.service';

/** Push broadcasts / campaigns / device registry (PushBroadcastService). Templates (code default + DB override), in-app inbox, push (FCM / log), email (Resend / log), dispatch log. */
@Global()
@Module({
  controllers: [NotificationsController, PushAdminController, PushOpenController],
  providers: [NotificationsService, NotificationPreferencesService, PushBroadcastService],
  exports: [NotificationsService, NotificationPreferencesService],
})
export class NotificationsModule {}
