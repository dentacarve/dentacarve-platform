import { Global, Module } from '@nestjs/common';
import { AnalyticsAdminService } from './analytics-admin.service';
import { AdminAnalyticsController, EventsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';

/**
 * Event layer: POST /v1/events ingest, server-side conversion emission
 * (AnalyticsService.emit — global so business modules can call it),
 * sign-up attribution, retention cron and the admin analytics endpoints.
 */
@Global()
@Module({
  controllers: [EventsController, AdminAnalyticsController],
  providers: [AnalyticsService, AnalyticsAdminService],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
