import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Post,
  Query,
  StreamableFile,
} from '@nestjs/common';
import { ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import {
  AnalyticsAcquisitionSchema,
  type AnalyticsEventsQuery,
  AnalyticsEventsPageSchema,
  AnalyticsEventsQuerySchema,
  AnalyticsOverviewSchema,
  type AnalyticsRangeQuery,
  AnalyticsRangeQuerySchema,
  AnalyticsTopSchema,
  type IngestEventsRequest,
  IngestEventsRequestSchema,
  IngestEventsResponseSchema,
} from '@dd/shared';
import type { z } from 'zod';
import {
  ApiAuth,
  type AuthContext,
  CurrentAuth,
  Public,
  RequirePermission,
} from '../../common/auth.decorators';
import { ApiZodBody, ApiZodQuery, ApiZodResponse } from '../../common/openapi';
import { RateLimit } from '../../common/throttle';
import { ZodPipe } from '../../common/zod-validation.pipe';
import { AuditService } from '../audit/audit.service';
import { AnalyticsAdminService } from './analytics-admin.service';
import { AnalyticsService } from './analytics.service';

/**
 * First-party event ingest. Public (marketing pages fire before sign-in);
 * a valid bearer token attaches userId/orgId. Bounded per request (50 events),
 * per route (@RateLimit) and per IP per hour (service). Bots are accepted
 * silently and stored nowhere.
 */
@ApiTags('analytics')
@Controller('events')
export class EventsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Public()
  @RateLimit({ limit: 60, windowSeconds: 60 })
  @Post()
  @HttpCode(202)
  @ApiOperation({
    summary: 'Ingest a batch of analytics events (max 50; catalogue-whitelisted properties only)',
  })
  @ApiZodBody(IngestEventsRequestSchema)
  @ApiZodResponse(IngestEventsResponseSchema)
  ingest(
    @Body(new ZodPipe(IngestEventsRequestSchema)) body: IngestEventsRequest,
    @Headers('authorization') authorization?: string,
    @Headers('x-org-id') orgId?: string,
  ) {
    return this.analytics.ingest(
      body,
      AnalyticsService.callerFromContext({ authorization, 'x-org-id': orgId }),
    );
  }
}

const REPORT_PERMS = ['report.view', 'report.finance'];
type RangeQ = z.output<typeof AnalyticsRangeQuerySchema>;
type EventsQ = z.output<typeof AnalyticsEventsQuerySchema>;

/** Admin analytics (same permission gate as admin reports). */
@ApiTags('analytics')
@ApiAuth()
@Controller('admin/analytics')
export class AdminAnalyticsController {
  constructor(
    private readonly admin: AnalyticsAdminService,
    private readonly audit: AuditService,
  ) {}

  @Get('overview')
  @ApiOperation({ summary: 'Funnel (visitors → sign-ups → first order → approved → paid) + daily' })
  @RequirePermission(REPORT_PERMS, 'platform')
  @ApiZodQuery(AnalyticsRangeQuerySchema)
  @ApiZodResponse(AnalyticsOverviewSchema)
  overview(@Query(new ZodPipe(AnalyticsRangeQuerySchema)) q: RangeQ) {
    return this.admin.overview(q as AnalyticsRangeQuery);
  }

  @Get('acquisition')
  @ApiOperation({ summary: 'Sessions, sign-ups and orders by source / medium / campaign' })
  @RequirePermission(REPORT_PERMS, 'platform')
  @ApiZodQuery(AnalyticsRangeQuerySchema)
  @ApiZodResponse(AnalyticsAcquisitionSchema)
  acquisition(@Query(new ZodPipe(AnalyticsRangeQuerySchema)) q: RangeQ) {
    return this.admin.acquisition(q as AnalyticsRangeQuery);
  }

  @Get('top')
  @ApiOperation({ summary: 'Top pages, CTAs and events' })
  @RequirePermission(REPORT_PERMS, 'platform')
  @ApiZodQuery(AnalyticsRangeQuerySchema)
  @ApiZodResponse(AnalyticsTopSchema)
  top(@Query(new ZodPipe(AnalyticsRangeQuerySchema)) q: RangeQ) {
    return this.admin.top(q as AnalyticsRangeQuery);
  }

  @Get('events')
  @ApiOperation({ summary: 'Events explorer (filters + keyset paging, newest first)' })
  @RequirePermission(REPORT_PERMS, 'platform')
  @ApiZodQuery(AnalyticsEventsQuerySchema)
  @ApiZodResponse(AnalyticsEventsPageSchema)
  events(@Query(new ZodPipe(AnalyticsEventsQuerySchema)) q: EventsQ) {
    return this.admin.events(q as AnalyticsEventsQuery & { limit: number });
  }

  @Get('events/export')
  @ApiOperation({ summary: 'Export the filtered events as CSV (max 50,000 rows)' })
  @RequirePermission(REPORT_PERMS, 'platform')
  @RateLimit({ limit: 10, windowSeconds: 60, by: 'user' })
  @ApiZodQuery(AnalyticsEventsQuerySchema)
  @ApiProduces('text/csv')
  @Header('cache-control', 'private, no-store')
  async exportCsv(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodPipe(AnalyticsEventsQuerySchema)) q: EventsQ,
  ) {
    const { csv, rows } = await this.admin.exportCsv(q as AnalyticsEventsQuery & { limit: number });
    await this.audit.record({
      action: 'analytics.events.exported',
      entityType: 'AnalyticsEvent',
      entityId: 'export',
      actorUserId: auth.userId,
      after: { from: q.from, to: q.to, name: q.name ?? null, rows },
    });
    return new StreamableFile(csv, {
      type: 'text/csv; charset=utf-8',
      disposition: `attachment; filename="analytics-events-${q.from}_${q.to}.csv"`,
    });
  }
}
