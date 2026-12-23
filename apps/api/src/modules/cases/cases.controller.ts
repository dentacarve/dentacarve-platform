import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApproveRequestSchema,
  type ApproveRequest,
  CancelCaseRequestSchema,
  type CancelCaseRequest,
  CaseBundleResponseSchema,
  CaseOpenPaymentResponseSchema,
  CaseDetailSchema,
  CaseListQuerySchema,
  type CaseListQuery,
  CaseNoteDtoSchema,
  CreateCaseNoteRequestSchema,
  type CreateCaseNoteRequest,
  CaseSummarySchema,
  CaseTransitionRequestSchema,
  type CaseTransitionRequest,
  CreateCaseRequestSchema,
  type CreateIntakeRequest,
  CreateIntakeRequestSchema,
  type CreateCaseRequest,
  CreateDesignVersionRequestSchema,
  type CreateDesignVersionRequest,
  CreateOrderRequestSchema,
  type CreateOrderRequest,
  CreateOrderResponseSchema,
  DesignVersionDetailSchema,
  paginated,
  RequestChangesRequestSchema,
  type RequestChangesRequest,
  SubmitCaseRequestSchema,
  type SubmitCaseRequest,
  UpdateCaseRequestSchema,
  type UpdateCaseRequest,
} from '@dd/shared';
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
import { z } from 'zod';
import { CasesService } from './cases.service';

const IDEMPOTENCY = ApiHeader({
  name: 'idempotency-key',
  required: false,
  description: 'Retry-safe create: same key returns the same order',
});

function channelOf(auth: AuthContext): string {
  return auth.platform === 'web' ? 'WEB' : 'MOBILE';
}

@ApiTags('cases')
@ApiAuth()
@Controller()
export class CasesController {
  constructor(private readonly cases: CasesService) {}

  @Post('orders')
  @RequirePermission('case.create')
  @IDEMPOTENCY
  @ApiOperation({
    summary: 'Create an order with 1..20 draft cases (each priced, with its own status and SLA)',
  })
  @ApiZodBody(CreateOrderRequestSchema)
  @ApiZodResponse(CreateOrderResponseSchema)
  createOrder(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Body(new ZodPipe(CreateOrderRequestSchema)) body: CreateOrderRequest,
    @Headers('idempotency-key') key?: string,
  ) {
    return this.cases.createOrder(auth.userId, access, body.cases, {
      channel: channelOf(auth),
      idempotencyKey: key?.slice(0, 100),
    });
  }

  @Post('cases')
  @RequirePermission('case.create')
  @IDEMPOTENCY
  @ApiOperation({ summary: 'Create a single draft case (an order of one)' })
  @ApiZodBody(CreateCaseRequestSchema)
  @ApiZodResponse(CaseDetailSchema)
  async create(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Body(new ZodPipe(CreateCaseRequestSchema)) body: CreateCaseRequest,
    @Headers('idempotency-key') key?: string,
  ) {
    const { organizationId: _o, ...input } = body;
    const r = await this.cases.createOrder(auth.userId, access, [input], {
      channel: channelOf(auth),
      idempotencyKey: key?.slice(0, 100),
    });
    return r.cases[0];
  }

  @Post('cases/intake')
  @RequirePermission('case.create')
  @IDEMPOTENCY
  @ApiOperation({
    summary:
      'Upload-first draft: no case type yet. Upload scans (slots scan / other) and a VOICE_NOTE, then PATCH /cases/:id with the case type, teeth, Rx and tier',
  })
  @ApiZodBody(CreateIntakeRequestSchema)
  @ApiZodResponse(CaseDetailSchema)
  createIntake(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Body(new ZodPipe(CreateIntakeRequestSchema)) body: CreateIntakeRequest,
    @Headers('idempotency-key') key?: string,
  ) {
    return this.cases.createIntake(auth.userId, access, body, {
      channel: channelOf(auth),
      idempotencyKey: key?.slice(0, 100),
    });
  }

  @Get('cases')
  @RequirePermission(['case.view', 'case.view.all'])
  @ApiOperation({
    summary:
      "List the organisation's cases (filters: status (comma list), caseTypeCode, tierCode, q)",
  })
  @ApiZodQuery(CaseListQuerySchema)
  @ApiZodResponse(paginated(CaseSummarySchema))
  list(
    @CurrentAccess() access: AccessContext,
    @Query(new ZodPipe(CaseListQuerySchema)) q: CaseListQuery,
  ) {
    return this.cases.list(access, q);
  }

  @Get('cases/:id')
  @RequirePermission(['case.view', 'case.view.all', 'case.design', 'case.qc'], 'case')
  @PhiAccess('CASE_VIEW')
  @ApiOperation({
    summary: 'Case detail: files, timeline, activity, design versions, allowed actions',
  })
  @ApiZodResponse(CaseDetailSchema)
  get(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
  ) {
    return this.cases.detail(id, auth.userId, access);
  }

  @Patch('cases/:id')
  @RequirePermission('case.update', 'case')
  @ApiOperation({ summary: 'Edit a draft (re-priced)' })
  @ApiZodBody(UpdateCaseRequestSchema)
  @ApiZodResponse(CaseDetailSchema)
  update(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
    @Body(new ZodPipe(UpdateCaseRequestSchema)) body: UpdateCaseRequest,
  ) {
    return this.cases.updateDraft(auth.userId, id, access, body);
  }

  @Delete('cases/:id')
  @HttpCode(204)
  @RequirePermission(['case.update', 'case.cancel'], 'case')
  @ApiOperation({ summary: 'Delete a draft (submitted cases are cancelled instead)' })
  async remove(@CurrentAuth() auth: AuthContext, @Param('id') id: string): Promise<void> {
    await this.cases.deleteDraft(auth.userId, id);
  }

  @Post('cases/:id/submit')
  @HttpCode(200)
  @RequirePermission('case.submit', 'case')
  @ApiOperation({
    summary:
      'Submit a draft: checks required files + Rx, re-prices (412 if the price changed), stores the snapshot, starts the SLA',
  })
  @ApiZodBody(SubmitCaseRequestSchema)
  @ApiZodResponse(CaseDetailSchema)
  submit(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
    @Body(new ZodPipe(SubmitCaseRequestSchema)) body: SubmitCaseRequest,
  ) {
    return this.cases.submit(auth.userId, id, access, body);
  }

  @Post('cases/:id/resubmit')
  @HttpCode(200)
  @RequirePermission(['case.update', 'case.submit'], 'case')
  @ApiOperation({ summary: 'Send an on-hold case back for checking after fixing it' })
  @ApiZodResponse(CaseDetailSchema)
  resubmit(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
  ) {
    return this.cases.resubmit(auth.userId, id, access);
  }

  @Post('cases/:id/cancel')
  @HttpCode(200)
  @RequirePermission('case.cancel', 'case')
  @ApiOperation({ summary: 'Cancel (free until design starts)' })
  @ApiZodBody(CancelCaseRequestSchema)
  @ApiZodResponse(CaseDetailSchema)
  cancel(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
    @Body(new ZodPipe(CancelCaseRequestSchema)) body: CancelCaseRequest,
  ) {
    return this.cases.cancel(auth.userId, id, access, body.reason);
  }

  @Post('cases/:id/approve')
  @HttpCode(200)
  @RequirePermission('case.approve', 'case')
  @ApiOperation({ summary: 'Approve the latest preview — moves the case to payment' })
  @ApiZodBody(ApproveRequestSchema)
  @ApiZodResponse(CaseDetailSchema)
  approve(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
    @Body(new ZodPipe(ApproveRequestSchema)) body: ApproveRequest,
  ) {
    return this.cases.approve(auth.userId, id, access, body);
  }

  @Post('cases/:id/request-changes')
  @HttpCode(200)
  @RequirePermission('case.request_changes', 'case')
  @ApiOperation({ summary: 'Ask for changes: a comment plus optional 3D-anchored pins' })
  @ApiZodBody(RequestChangesRequestSchema)
  @ApiZodResponse(CaseDetailSchema)
  requestChanges(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
    @Body(new ZodPipe(RequestChangesRequestSchema)) body: RequestChangesRequest,
  ) {
    return this.cases.requestChanges(auth.userId, id, access, body);
  }

  @Post('cases/:id/transition')
  @HttpCode(200)
  @RequirePermission(
    ['case.intake', 'case.assign', 'case.design', 'case.qc', 'payment.verify', 'case.cancel.any'],
    'case',
  )
  @ApiOperation({
    summary:
      'Staff/designer status change (intake, assign, start design, QC pass/fail, hold) — only along workflow transitions',
  })
  @ApiZodBody(CaseTransitionRequestSchema)
  @ApiZodResponse(CaseDetailSchema)
  transition(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
    @Body(new ZodPipe(CaseTransitionRequestSchema)) body: CaseTransitionRequest,
  ) {
    return this.cases.staffTransition(auth.userId, id, access, body);
  }

  @Post('cases/:id/notes')
  @RequirePermission(
    ['case.view', 'case.view.all', 'case.design', 'case.qc', 'case.note.internal'],
    'case',
  )
  @ApiOperation({
    summary: 'Add a case note (CUSTOMER = visible to the clinic; INTERNAL = staff only)',
  })
  @ApiZodBody(CreateCaseNoteRequestSchema)
  @ApiZodResponse(z.array(CaseNoteDtoSchema))
  addNote(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
    @Body(new ZodPipe(CreateCaseNoteRequestSchema)) body: CreateCaseNoteRequest,
  ) {
    return this.cases.addNote(auth.userId, id, access, body);
  }

  @Post('cases/:id/design-versions')
  @RequirePermission('case.design', 'case')
  @ApiOperation({ summary: 'Designer: submit a design version from uploaded OUTPUT_* files' })
  @ApiZodBody(CreateDesignVersionRequestSchema)
  @ApiZodResponse(DesignVersionDetailSchema)
  createVersion(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
    @Body(new ZodPipe(CreateDesignVersionRequestSchema)) body: CreateDesignVersionRequest,
  ) {
    return this.cases.createDesignVersion(auth.userId, id, access, body);
  }

  @Get('cases/:id/design-versions/:versionId')
  @RequirePermission(['case.view', 'case.view.all', 'case.design', 'case.qc'], 'case')
  @PhiAccess('PREVIEW_VIEW')
  @ApiOperation({
    summary:
      'Design version: protected preview mesh URL (watermarked, not the final file), outputs (locked until paid), comments',
  })
  @ApiZodResponse(DesignVersionDetailSchema)
  version(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
    @Param('versionId') versionId: string,
  ) {
    return this.cases.designVersion(auth.userId, id, versionId, access);
  }

  @Get('cases/:id/payment')
  @RequirePermission(['payment.pay', 'case.view'], 'case')
  @ApiOperation({
    summary:
      'The unfinished payment for this case (resume a bank transfer / checkout); null when none',
  })
  @ApiZodResponse(CaseOpenPaymentResponseSchema)
  async payment(@Param('id') id: string) {
    return { openPayment: await this.cases.openPayment(id) };
  }

  @Get('cases/:id/bundle')
  @RequirePermission('file.download.output', 'case')
  @PhiAccess('BUNDLE')
  @ApiOperation({ summary: 'Final files with short-lived links (402 PAYMENT_REQUIRED until paid)' })
  @ApiZodResponse(CaseBundleResponseSchema)
  bundle(@CurrentAuth() auth: AuthContext, @Param('id') id: string) {
    return this.cases.bundle(auth.userId, id);
  }
}
