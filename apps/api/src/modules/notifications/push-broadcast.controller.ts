import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  PushAnalyticsSchema,
  PushAudiencePreviewSchema,
  PushAudienceSchema,
  PushBroadcastRequestSchema,
  PushCampaignDtoSchema,
  PushDeviceListQuerySchema,
  PushDevicePageSchema,
  PushOpenRequestSchema,
  PushPruneRequestSchema,
  PushSendResultSchema,
  PushStatsSchema,
  PushTargetOptionSchema,
  PushTestRequestSchema,
} from '@dd/shared';
import { z } from 'zod';
import {
  ApiAuth,
  type AuthContext,
  CurrentAuth,
  RequirePermission,
} from '../../common/auth.decorators';
import { ApiZodBody, ApiZodQuery, ApiZodResponse } from '../../common/openapi';
import { ZodPipe } from '../../common/zod-validation.pipe';
import { PushBroadcastService } from './push-broadcast.service';

type Out<T extends z.ZodTypeAny> = z.output<T>;
/** notification.broadcast once seeded; notification.template.edit keeps existing admins working before the re-seed. */
const PUSH_ADMIN = ['notification.broadcast', 'notification.template.edit'];
const ReasonSchema = z.object({ reason: z.string().max(500).optional() });
const LimitQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  includeTests: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});
const DaysQuerySchema = z.object({ days: z.coerce.number().int().min(1).max(90).default(30) });
const SearchQuerySchema = z.object({ q: z.string().max(100).default('') });

@ApiTags('admin')
@ApiAuth()
@Controller('admin/push')
export class PushAdminController {
  constructor(private readonly push: PushBroadcastService) {}

  @Get('stats')
  @ApiOperation({ summary: 'Push dashboard tiles: devices, reach, 7-day delivery, provider' })
  @RequirePermission(PUSH_ADMIN, 'platform')
  @ApiZodResponse(PushStatsSchema)
  stats() {
    return this.push.stats();
  }

  @Get('analytics')
  @ApiOperation({ summary: 'Daily sent / failed push dispatches and split per event' })
  @RequirePermission(PUSH_ADMIN, 'platform')
  @ApiZodQuery(DaysQuerySchema)
  @ApiZodResponse(PushAnalyticsSchema)
  analytics(@Query(new ZodPipe(DaysQuerySchema)) q: Out<typeof DaysQuerySchema>) {
    return this.push.analytics(q.days);
  }

  @Post('audience/preview')
  @HttpCode(200)
  @ApiOperation({ summary: 'How many devices / users an audience reaches (nothing is sent)' })
  @RequirePermission(PUSH_ADMIN, 'platform')
  @ApiZodBody(PushAudienceSchema)
  @ApiZodResponse(PushAudiencePreviewSchema)
  preview(@Body(new ZodPipe(PushAudienceSchema)) a: Out<typeof PushAudienceSchema>) {
    return this.push.preview(a);
  }

  @Post('broadcasts')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Send a broadcast now, schedule it (scheduledFor), or dry-run the audience',
  })
  @RequirePermission(PUSH_ADMIN, 'platform')
  @ApiZodBody(PushBroadcastRequestSchema)
  @ApiZodResponse(PushSendResultSchema)
  broadcast(
    @CurrentAuth() a: AuthContext,
    @Body(new ZodPipe(PushBroadcastRequestSchema)) body: Out<typeof PushBroadcastRequestSchema>,
  ) {
    return this.push.broadcast(a.userId, body);
  }

  @Post('test')
  @HttpCode(200)
  @ApiOperation({ summary: 'Send a test push to your own registered devices' })
  @RequirePermission(PUSH_ADMIN, 'platform')
  @ApiZodBody(PushTestRequestSchema)
  @ApiZodResponse(PushCampaignDtoSchema)
  test(
    @CurrentAuth() a: AuthContext,
    @Body(new ZodPipe(PushTestRequestSchema)) body: Out<typeof PushTestRequestSchema>,
  ) {
    return this.push.test(a.userId, body);
  }

  @Get('campaigns')
  @ApiOperation({ summary: 'Broadcast history with sent / failed / opened counts' })
  @RequirePermission(PUSH_ADMIN, 'platform')
  @ApiZodQuery(LimitQuerySchema)
  @ApiZodResponse(z.array(PushCampaignDtoSchema))
  campaigns(@Query(new ZodPipe(LimitQuerySchema)) q: Out<typeof LimitQuerySchema>) {
    return this.push.campaigns(q);
  }

  @Post('campaigns/:id/cancel')
  @HttpCode(200)
  @ApiOperation({ summary: 'Cancel a scheduled broadcast that has not gone out yet' })
  @RequirePermission(PUSH_ADMIN, 'platform')
  @ApiZodBody(ReasonSchema)
  @ApiZodResponse(PushCampaignDtoSchema)
  cancel(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    @Body(new ZodPipe(ReasonSchema)) body: Out<typeof ReasonSchema>,
  ) {
    return this.push.cancel(a.userId, id, body.reason);
  }

  @Get('devices')
  @ApiOperation({ summary: 'Device registry (token preview only)' })
  @RequirePermission(PUSH_ADMIN, 'platform')
  @ApiZodQuery(PushDeviceListQuerySchema)
  @ApiZodResponse(PushDevicePageSchema)
  devices(@Query(new ZodPipe(PushDeviceListQuerySchema)) q: Out<typeof PushDeviceListQuerySchema>) {
    return this.push.devices(q);
  }

  @Delete('devices/:id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Remove one device registration' })
  @RequirePermission(PUSH_ADMIN, 'platform')
  async deleteDevice(@CurrentAuth() a: AuthContext, @Param('id') id: string): Promise<void> {
    await this.push.deleteDevice(a.userId, id);
  }

  @Post('devices/prune')
  @HttpCode(200)
  @ApiOperation({ summary: 'Delete devices that have not checked in for N days' })
  @RequirePermission(PUSH_ADMIN, 'platform')
  @ApiZodBody(PushPruneRequestSchema)
  prune(
    @CurrentAuth() a: AuthContext,
    @Body(new ZodPipe(PushPruneRequestSchema)) body: Out<typeof PushPruneRequestSchema>,
  ) {
    return this.push.prune(a.userId, body.olderThanDays);
  }

  @Get('targets/orgs')
  @ApiOperation({ summary: 'Composer: find a customer organisation (with reachable devices)' })
  @RequirePermission(PUSH_ADMIN, 'platform')
  @ApiZodQuery(SearchQuerySchema)
  @ApiZodResponse(z.array(PushTargetOptionSchema))
  orgs(@Query(new ZodPipe(SearchQuerySchema)) q: Out<typeof SearchQuerySchema>) {
    return this.push.searchOrgs(q.q);
  }

  @Get('targets/users')
  @ApiOperation({ summary: 'Composer: find a user (with registered devices)' })
  @RequirePermission(PUSH_ADMIN, 'platform')
  @ApiZodQuery(SearchQuerySchema)
  @ApiZodResponse(z.array(PushTargetOptionSchema))
  users(@Query(new ZodPipe(SearchQuerySchema)) q: Out<typeof SearchQuerySchema>) {
    return this.push.searchUsers(q.q);
  }
}

@ApiTags('notifications')
@ApiAuth()
@Controller('me')
export class PushOpenController {
  constructor(private readonly push: PushBroadcastService) {}

  @Post('push-opens')
  @HttpCode(204)
  @ApiOperation({ summary: 'The app reports a tap on a broadcast (opened count)' })
  @ApiZodBody(PushOpenRequestSchema)
  async open(
    @CurrentAuth() a: AuthContext,
    @Body(new ZodPipe(PushOpenRequestSchema)) body: Out<typeof PushOpenRequestSchema>,
  ): Promise<void> {
    await this.push.recordOpen(a.userId, body.campaignId);
  }
}
