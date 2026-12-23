import { Module } from '@nestjs/common';
import { ReportDataService } from './report-data.service';
import { AdminReportsController, StatementsController } from './reports.controller';
import { ReportsService } from './reports.service';
import { StatementsService } from './statements.service';

/** Phase 4: admin reports (sync + background runs), customer and designer statements. */
@Module({
  controllers: [AdminReportsController, StatementsController],
  providers: [ReportDataService, ReportsService, StatementsService],
  exports: [ReportsService, StatementsService],
})
export class ReportsModule {}
