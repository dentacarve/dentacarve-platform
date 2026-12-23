import { Module } from '@nestjs/common';
import { DesignerBriefService } from './brief.service';
import { AdminDesignersController, DesignerController, QcController } from './designers.controller';
import { DesignersService } from './designers.service';
import { EarningsService } from './earnings.service';
import { QcService } from './qc.service';
import { SlaService } from './sla.service';

/** Designer team, production queue, assignment, QC, SLA breach detection, earnings. */
@Module({
  controllers: [DesignerController, QcController, AdminDesignersController],
  providers: [DesignersService, DesignerBriefService, QcService, EarningsService, SlaService],
  exports: [DesignersService],
})
export class DesignersModule {}
