import { Global, Module } from '@nestjs/common';
import { CasesController } from './cases.controller';
import { CasesService } from './cases.service';
import { PreviewService } from './preview.service';
import { ReviewLoopController } from './review-loop.controller';
import { ReviewLoopService } from './review-loop.service';
import { WorkflowService } from './workflow.service';

/** Orders, cases, Rx, teeth, workflow transitions, SLA clock, revisions, approvals, previews. */
@Global()
@Module({
  controllers: [CasesController, ReviewLoopController],
  providers: [CasesService, WorkflowService, PreviewService, ReviewLoopService],
  exports: [CasesService, WorkflowService, PreviewService, ReviewLoopService],
})
export class CasesModule {}
