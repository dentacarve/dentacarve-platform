import { Global, Module } from '@nestjs/common';
import { AlertsController } from './alerts.controller';
import { AlertsService } from './alerts.service';
import { ClientErrorsController } from './client-errors.controller';
import { ErrorSink } from './error-sink.service';

/**
 * Monitoring (in-house Sentry/OTel subset). Phase 0: ErrorSink hook used by
 * the global exception filter. Next: client error ingestion endpoint
 * (web/mobile), request sampling, job-run dashboard. Phase 3: alert rules
 * (AlertsService, evaluated by the hourly cron).
 */
@Global()
@Module({
  controllers: [ClientErrorsController, AlertsController],
  providers: [ErrorSink, AlertsService],
  exports: [ErrorSink, AlertsService],
})
export class MonitoringModule {}
