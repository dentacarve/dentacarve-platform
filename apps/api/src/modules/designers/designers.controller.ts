import { Body, Controller, Get, HttpCode, Param, Post, Put, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AssignCaseRequestSchema,
  type AssignCaseRequest,
  AssignmentResultSchema,
  DesignerProfileDtoSchema,
  EarningAdjustmentRequestSchema,
  type EarningAdjustmentRequest,
  EarningsQuerySchema,
  EarningsSummarySchema,
  DesignerCaseBriefSchema,
  DesignerEarningDtoSchema,
  MarkEarningsPaidRequestSchema,
  type MarkEarningsPaidRequest,
  paginated,
  QcCaseViewSchema,
  QcChecklistSchema,
  QcReviewRequestSchema,
  QueueItemSchema,
  QueueQuerySchema,
  type QueueQueryParsed,
  UnassignCaseRequestSchema,
  type UnassignCaseRequest,
  UpsertDesignerProfileRequestSchema,
  type UpsertDesignerProfileRequest,
} from '@dd/shared';
import { z } from 'zod';
import {
  type AccessContext,
  ApiAuth,
  type AuthContext,
  CurrentAccess,
  CurrentAuth,
  PhiAccess,
  RequirePermission,
} from '../../common/auth.decorators';
import { ApiZodBody, ApiZodQuery, ApiZodResponse } from '../../common/openapi';
import { ZodPipe } from '../../common/zod-validation.pipe';
import { DesignerBriefService } from './brief.service';
import { DesignersService } from './designers.service';
import { EarningsService } from './earnings.service';
import { QcService } from './qc.service';

type EarningsQ = z.output<typeof EarningsQuerySchema>;

@ApiTags('designer')
@ApiAuth()
@Controller()
export class DesignerController {
  constructor(
    private readonly designers: DesignersService,
    private readonly earnings: EarningsService,
    private readonly briefs: DesignerBriefService,
    private readonly qc: QcService,
  ) {}

  @Get('designer/cases/:id/self-check')
  // The case type's QC checklist, for the designer's self-check before sending to QC.
  @RequirePermission(['case.design', 'case.qc', 'case.view.all'], 'case')
  @ApiOperation({
    summary: 'Self-check list for the assigned designer (the case type QC checklist)',
  })
  @ApiZodResponse(QcChecklistSchema)
  async selfCheck(@Param('id') id: string) {
    return (await this.qc.view(id)).checklist;
  }

  @Get('designer/cases/:id/brief')
  // 'case' scope: designers / QC only reach cases assigned to them (BR-18).
  @RequirePermission(['case.design', 'case.qc', 'case.view.all'], 'case')
  @PhiAccess('CASE_VIEW')
  @ApiOperation({
    summary:
      'Designer case brief: doctor uploads, comment + voice notes, Rx with labels, SLA, drafts, approval, change requests, final files. De-identified (FR-026).',
  })
  @ApiZodResponse(DesignerCaseBriefSchema)
  brief(@CurrentAuth() auth: AuthContext, @Param('id') id: string) {
    return this.briefs.brief(id, auth.userId);
  }

  @Get('designer/queue')
  @RequirePermission(['case.design', 'case.assign', 'case.view.all'], 'platform')
  @ApiOperation({
    summary:
      'Production queue sorted by SLA risk (scope=mine | unassigned | all). De-identified rows.',
  })
  @ApiZodQuery(QueueQuerySchema)
  @ApiZodResponse(paginated(QueueItemSchema))
  queue(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Query(new ZodPipe(QueueQuerySchema)) q: QueueQueryParsed,
  ) {
    return this.designers.queue(auth.userId, access.permissions, q, 'design');
  }

  @Get('designer/me')
  @ApiOperation({ summary: 'My designer profile (skills, shift, capacity)' })
  @RequirePermission(['case.design', 'case.qc'], 'platform')
  @ApiZodResponse(DesignerProfileDtoSchema)
  me(@CurrentAuth() auth: AuthContext) {
    return this.designers.getProfile(auth.userId);
  }

  @Get('designer/earnings')
  @RequirePermission('case.design', 'platform')
  @ApiOperation({ summary: 'My earnings ledger + totals' })
  @ApiZodQuery(EarningsQuerySchema)
  @ApiZodResponse(EarningsSummarySchema)
  myEarnings(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodPipe(EarningsQuerySchema)) q: EarningsQ,
  ) {
    return this.earnings.list({ ...q, designerId: auth.userId });
  }

  @Post('designer/queue/next')
  @HttpCode(200)
  @RequirePermission('case.design', 'platform')
  @ApiOperation({
    summary: 'Assign me the next best case (skill + capacity + SLA risk); 204 when there is none',
  })
  @ApiZodResponse(AssignmentResultSchema)
  async next(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Res({ passthrough: true }) res: Response,
  ) {
    const r = await this.designers.next(auth.userId, access.permissions);
    if (!r) res.status(204);
    return r ?? undefined;
  }

  @Post('designer/cases/:id/claim')
  @HttpCode(200)
  @RequirePermission('case.design', 'platform')
  @ApiOperation({
    summary:
      'Take an unassigned case (skills + capacity checked; designers.assignment.allowSelfClaim)',
  })
  @ApiZodResponse(AssignmentResultSchema)
  claim(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
  ) {
    return this.designers.claim(auth.userId, access.permissions, id);
  }

  @Post('cases/:id/assign')
  @HttpCode(200)
  @RequirePermission('case.assign', 'platform')
  @ApiOperation({
    summary:
      'Assign / reassign a designer; omit designerUserId to auto-assign by the configured strategy',
  })
  @ApiZodBody(AssignCaseRequestSchema)
  @ApiZodResponse(AssignmentResultSchema)
  assign(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
    @Body(new ZodPipe(AssignCaseRequestSchema)) body: AssignCaseRequest,
  ) {
    return this.designers.assign(auth.userId, access.permissions, id, body);
  }

  @Post('cases/:id/unassign')
  @HttpCode(200)
  @RequirePermission(['case.assign', 'case.design'], 'platform')
  @ApiOperation({
    summary: 'Back to the pool (staff, or the assigned designer releasing their own case)',
  })
  @ApiZodBody(UnassignCaseRequestSchema)
  @ApiZodResponse(AssignmentResultSchema)
  unassign(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
    @Body(new ZodPipe(UnassignCaseRequestSchema)) body: UnassignCaseRequest,
  ) {
    return this.designers.unassign(auth.userId, access.permissions, id, body);
  }
}

@ApiTags('qc')
@ApiAuth()
@Controller('qc')
export class QcController {
  constructor(
    private readonly designers: DesignersService,
    private readonly qc: QcService,
  ) {}

  @Get('queue')
  @ApiOperation({ summary: 'QC queue (SLA-risk ordered, de-identified)' })
  @RequirePermission(['case.qc', 'case.view.all'], 'platform')
  @ApiZodQuery(QueueQuerySchema)
  @ApiZodResponse(paginated(QueueItemSchema))
  queue(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Query(new ZodPipe(QueueQuerySchema)) q: QueueQueryParsed,
  ) {
    return this.designers.queue(auth.userId, access.permissions, q, 'qc');
  }

  @Get('cases/:id')
  @RequirePermission(['case.qc', 'case.view.all'], 'platform')
  @ApiOperation({ summary: 'QC checklist for the case type + latest version + review history' })
  @ApiZodResponse(QcCaseViewSchema)
  view(@Param('id') id: string) {
    return this.qc.view(id);
  }

  @Post('cases/:id/claim')
  @ApiOperation({ summary: 'Take a case for QC review' })
  @HttpCode(200)
  @RequirePermission('case.qc', 'platform')
  @ApiZodResponse(QcCaseViewSchema)
  claim(@CurrentAuth() auth: AuthContext, @Param('id') id: string) {
    return this.qc.claim(auth.userId, id);
  }

  @Post('cases/:id/review')
  @HttpCode(200)
  @RequirePermission('case.qc', 'platform')
  @ApiOperation({
    summary: 'PASS -> preview processing; FAIL (reasons) -> back to design (rework)',
  })
  @ApiZodBody(QcReviewRequestSchema)
  @ApiZodResponse(QcCaseViewSchema)
  review(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
    @Body(new ZodPipe(QcReviewRequestSchema)) body: z.output<typeof QcReviewRequestSchema>,
  ) {
    return this.qc.review(auth.userId, access.permissions, id, body);
  }
}

@ApiTags('admin')
@ApiAuth()
@Controller('admin')
export class AdminDesignersController {
  constructor(
    private readonly designers: DesignersService,
    private readonly earnings: EarningsService,
  ) {}

  @Get('designers')
  @RequirePermission(['designer.manage', 'case.assign'], 'platform')
  @ApiOperation({ summary: 'Designer / QC team with skills, capacity, shift and live load' })
  @ApiZodResponse(z.array(DesignerProfileDtoSchema))
  list() {
    return this.designers.listProfiles();
  }

  @Get('designers/:userId')
  @ApiOperation({ summary: 'Designer profile' })
  @RequirePermission(['designer.manage', 'case.assign'], 'platform')
  @ApiZodResponse(DesignerProfileDtoSchema)
  get(@Param('userId') userId: string) {
    return this.designers.getProfile(userId);
  }

  @Put('designers/:userId')
  @RequirePermission('designer.manage', 'platform')
  @ApiOperation({ summary: 'Create/update a designer profile (and platform role)' })
  @ApiZodBody(UpsertDesignerProfileRequestSchema)
  @ApiZodResponse(DesignerProfileDtoSchema)
  put(
    @CurrentAuth() auth: AuthContext,
    @Param('userId') userId: string,
    @Body(new ZodPipe(UpsertDesignerProfileRequestSchema)) body: UpsertDesignerProfileRequest,
  ) {
    return this.designers.upsertProfile(auth.userId, userId, body);
  }

  @Get('designer-earnings')
  @ApiOperation({ summary: 'Designer earnings ledger with totals' })
  @RequirePermission(['designer.manage', 'payment.view'], 'platform')
  @ApiZodQuery(EarningsQuerySchema)
  @ApiZodResponse(EarningsSummarySchema)
  earningsList(@Query(new ZodPipe(EarningsQuerySchema)) q: EarningsQ) {
    return this.earnings.list(q);
  }

  @Post('designer-earnings/adjustments')
  @ApiOperation({ summary: 'Add an adjustment or reversal to a designer ledger' })
  @RequirePermission('designer.manage', 'platform')
  @ApiZodBody(EarningAdjustmentRequestSchema)
  @ApiZodResponse(DesignerEarningDtoSchema)
  adjust(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(EarningAdjustmentRequestSchema)) body: EarningAdjustmentRequest,
  ) {
    return this.earnings.adjust(auth.userId, body);
  }

  @Post('designer-earnings/mark-paid')
  @ApiOperation({ summary: 'Mark earnings as paid out' })
  @HttpCode(200)
  @RequirePermission(['designer.manage', 'payment.verify'], 'platform')
  @ApiZodBody(MarkEarningsPaidRequestSchema)
  @ApiZodResponse(z.object({ updated: z.number().int() }))
  markPaid(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(MarkEarningsPaidRequestSchema)) body: MarkEarningsPaidRequest,
  ) {
    return this.earnings.markPaid(auth.userId, body.ids, body.note);
  }
}
