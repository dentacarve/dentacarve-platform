import { Body, Controller, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AdminAiOverviewSchema,
  AiPrecheckSchema,
  CaseScanQualitySchema,
  type UpdateAiSettingsRequest,
  UpdateAiSettingsRequestSchema,
} from '@dd/shared';
import {
  type AccessContext,
  ApiAuth,
  type AuthContext,
  CurrentAccess,
  CurrentAuth,
  RequirePermission,
} from '../../common/auth.decorators';
import { ApiZodBody, ApiZodResponse } from '../../common/openapi';
import { ZodPipe } from '../../common/zod-validation.pipe';
import { AdminAiService } from './admin-ai.service';
import { AiDraftService } from './ai-draft.service';
import { ScanAnalysisService } from './scan-analysis.service';

@ApiTags('scan-quality')
@ApiAuth()
@Controller()
export class ScanAnalysisController {
  constructor(
    private readonly analyses: ScanAnalysisService,
    private readonly drafts: AiDraftService,
    private readonly admin: AdminAiService,
  ) {}

  @Get('cases/:id/scan-quality')
  @RequirePermission(['case.view', 'case.view.all'], 'case')
  @ApiOperation({
    summary:
      'Automatic scan pre-check of the uploaded scans (score, verdict, plain-English issues)',
  })
  @ApiZodResponse(CaseScanQualitySchema)
  quality(@Param('id') id: string, @CurrentAccess() access: AccessContext) {
    return this.analyses.caseQuality(id, { withReport: access.isStaff });
  }

  @Post('cases/:id/scan-quality/rerun')
  @HttpCode(200)
  @RequirePermission(['file.upload', 'case.design', 'case.intake'], 'case')
  @ApiOperation({ summary: 'Run the scan pre-check again for every scan on the case' })
  @ApiZodResponse(CaseScanQualitySchema)
  rerun(@Param('id') id: string) {
    return this.analyses.rerun(id);
  }

  @Get('designer/cases/:id/ai-precheck')
  @RequirePermission(['case.design', 'case.qc', 'case.view.all'], 'case')
  @ApiOperation({
    summary: 'Designer workspace: AI pre-check panel (full analysis + prep package)',
  })
  @ApiZodResponse(AiPrecheckSchema)
  precheck(@Param('id') id: string) {
    return this.drafts.precheck(id);
  }

  @Post('designer/cases/:id/ai-draft')
  @HttpCode(200)
  @RequirePermission(['case.design', 'case.assign'], 'case')
  @ApiOperation({ summary: 'Build (or rebuild) the AI prep package for this case' })
  @ApiZodResponse(AiPrecheckSchema)
  async draft(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    await this.drafts.enqueue(id, auth.userId);
    return this.drafts.precheck(id);
  }

  @Get('admin/ai')
  @RequirePermission(['config.view', 'config.edit'], 'platform')
  @ApiOperation({
    summary: 'AI & scan quality: providers, per-case-type toggles, thresholds, stats',
  })
  @ApiZodResponse(AdminAiOverviewSchema)
  overview() {
    return this.admin.overview();
  }

  @Put('admin/ai')
  @RequirePermission('config.edit', 'platform')
  @ApiOperation({
    summary: 'Update AI draft toggles and scan-quality thresholds (audited settings)',
  })
  @ApiZodBody(UpdateAiSettingsRequestSchema)
  @ApiZodResponse(AdminAiOverviewSchema)
  update(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Body(new ZodPipe(UpdateAiSettingsRequestSchema)) body: UpdateAiSettingsRequest,
  ) {
    return this.admin.update(auth.userId, access.permissions, body);
  }
}
