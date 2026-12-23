import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  MarkReadRequestSchema,
  NotificationPreferencesSchema,
  type UpdateNotificationPreferencesRequest,
  UpdateNotificationPreferencesRequestSchema,
  type MarkReadRequest,
  NotificationDtoSchema,
  NotificationListQuerySchema,
  type NotificationListQuery,
  paginated,
  RegisterPushDeviceRequestSchema,
  type RegisterPushDeviceRequest,
  UnreadCountResponseSchema,
} from '@dd/shared';
import { ApiAuth, type AuthContext, CurrentAuth } from '../../common/auth.decorators';
import { ApiZodBody, ApiZodQuery, ApiZodResponse } from '../../common/openapi';
import { ZodPipe } from '../../common/zod-validation.pipe';
import { NotificationPreferencesService } from './notification-preferences.service';
import { NotificationsService } from './notifications.service';

@ApiTags('notifications')
@ApiAuth()
@Controller()
export class NotificationsController {
  constructor(
    private readonly notifications: NotificationsService,
    private readonly prefs: NotificationPreferencesService,
  ) {}

  @Get('me/notification-preferences')
  @ApiOperation({
    summary: 'Push / e-mail / WhatsApp preferences (WhatsApp = latest consent record)',
  })
  @ApiZodResponse(NotificationPreferencesSchema)
  preferences(@CurrentAuth() auth: AuthContext) {
    return this.prefs.get(auth.userId);
  }

  @Put('me/notification-preferences')
  @ApiOperation({
    summary:
      'Update preferences; turning WhatsApp on/off appends a WHATSAPP consent record (needs a verified phone)',
  })
  @ApiZodBody(UpdateNotificationPreferencesRequestSchema)
  @ApiZodResponse(NotificationPreferencesSchema)
  updatePreferences(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(UpdateNotificationPreferencesRequestSchema))
    body: UpdateNotificationPreferencesRequest,
  ) {
    return this.prefs.update(auth.userId, body);
  }

  @Get('notifications')
  @ApiOperation({ summary: 'In-app inbox, newest first (keyset paging via nextCursor)' })
  @ApiZodQuery(NotificationListQuerySchema)
  @ApiZodResponse(paginated(NotificationDtoSchema))
  list(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodPipe(NotificationListQuerySchema)) q: NotificationListQuery,
  ) {
    return this.notifications.list(auth.userId, q);
  }

  @Get('notifications/unread-count')
  @ApiZodResponse(UnreadCountResponseSchema)
  async unread(@CurrentAuth() auth: AuthContext) {
    return { count: await this.notifications.unreadCount(auth.userId) };
  }

  @Post('notifications/read')
  @HttpCode(204)
  @ApiOperation({ summary: 'Mark notifications read (ids or all=true)' })
  @ApiZodBody(MarkReadRequestSchema)
  async markRead(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(MarkReadRequestSchema)) body: MarkReadRequest,
  ): Promise<void> {
    await this.notifications.markRead(auth.userId, body);
  }

  @Post('me/push-devices')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Register / refresh this device’s FCM token (call on sign-in and token rotation)',
  })
  @ApiZodBody(RegisterPushDeviceRequestSchema)
  async register(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(RegisterPushDeviceRequestSchema)) body: RegisterPushDeviceRequest,
  ): Promise<void> {
    await this.notifications.registerDevice(auth.userId, auth.sessionId, body);
  }

  @Delete('me/push-devices/:token')
  @HttpCode(204)
  @ApiOperation({ summary: 'Unregister a device token (only your own)' })
  async unregister(@CurrentAuth() auth: AuthContext, @Param('token') token: string): Promise<void> {
    await this.notifications.unregisterDevice(auth.userId, token);
  }
}
