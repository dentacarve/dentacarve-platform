import { Global, Module } from '@nestjs/common';
import { AdminAiService } from './admin-ai.service';
import { AiDraftService } from './ai-draft.service';
import { ScanAnalysisController } from './scan-analysis.controller';
import { ScanAnalysisService } from './scan-analysis.service';

/** Phase 4 (integrations-ai): scan pre-check jobs, submit gate, AI prep package, admin AI settings. Global so Files/Cases/Integrations can call it. */
@Global()
@Module({
  controllers: [ScanAnalysisController],
  providers: [ScanAnalysisService, AiDraftService, AdminAiService],
  exports: [ScanAnalysisService, AiDraftService],
})
export class ScanAnalysisModule {}
