import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import {
  CancelSubscriptionRequestSchema,
  type CancelSubscriptionRequest,
  ChangePlanRequestSchema,
  type ChangePlanRequest,
  ChangePlanResultSchema,
  CreditAdjustRequestSchema,
  CreditLedgerEntryDtoSchema,
  CreditsSummarySchema,
  InvoiceDtoSchema,
  InvoiceListQuerySchema,
  paginated,
  PaginationQuerySchema,
  PlanDtoSchema,
  PublicPlanDtoSchema,
  PublicPlansQuerySchema,
  SubscribeRequestSchema,
  type SubscribeRequest,
  SubscriptionDtoSchema,
  UpsertPlanRequestSchema,
} from '@dd/shared';
import { z } from 'zod';
import {
  type AccessContext,
  ApiAuth,
  type AuthContext,
  CurrentAccess,
  CurrentAuth,
  Public,
  RequirePermission,
} from '../../common/auth.decorators';
import { ApiZodBody, ApiZodQuery, ApiZodResponse } from '../../common/openapi';
import { RateLimit } from '../../common/throttle';
import { ZodPipe } from '../../common/zod-validation.pipe';
import { CreditsService } from './credits.service';
import { InvoicesService } from './invoices.service';
import { SubscriptionsService } from './subscriptions.service';

type PageQ = z.output<typeof PaginationQuerySchema>;
const pdf = (buf: Buffer, name: string) =>
  new StreamableFile(buf, {
    type: 'application/pdf',
    disposition: `inline; filename="${name.replace(/[^\w.-]+/g, '_')}.pdf"`,
  });

@ApiTags('billing')
@ApiAuth()
@Controller()
export class BillingController {
  constructor(
    private readonly subs: SubscriptionsService,
    private readonly invoices: InvoicesService,
  ) {}

  @Get('plans')
  @RequirePermission(['plan.view', 'plan.subscribe', 'case.create'])
  @ApiOperation({ summary: 'Plans this organisation can subscribe to (latest version of each)' })
  @ApiZodResponse(z.array(PlanDtoSchema))
  plans(@CurrentAccess() access: AccessContext) {
    return this.subs.listPlans(access.orgId);
  }

  @Get('subscription')
  @RequirePermission(['plan.view', 'plan.subscribe'])
  @ApiOperation({
    summary: 'Current subscription (null when none) with pending payment + credit balance',
  })
  @ApiZodResponse(SubscriptionDtoSchema.nullable())
  async current(@CurrentAccess() access: AccessContext, @Res() res: Response): Promise<void> {
    // Nest sends an EMPTY body for a null return value; clients expect JSON `null`.
    res.status(200).json(await this.subs.current(access.orgId!));
  }

  @Post('subscription')
  @RequirePermission('plan.subscribe')
  @ApiOperation({
    summary:
      'Subscribe: PENDING until the first payment is captured (pay pendingPayment), then ACTIVE + credits',
  })
  @ApiZodBody(SubscribeRequestSchema)
  @ApiZodResponse(SubscriptionDtoSchema)
  subscribe(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Body(new ZodPipe(SubscribeRequestSchema)) body: SubscribeRequest,
  ) {
    return this.subs.subscribe(auth.userId, access.orgId!, body);
  }

  @Post('subscription/change')
  @HttpCode(200)
  @RequirePermission('plan.subscribe')
  @ApiOperation({
    summary:
      'Upgrade / downgrade per subscriptions.proration (a prorated charge is returned as pendingPayment)',
  })
  @ApiZodBody(ChangePlanRequestSchema)
  @ApiZodResponse(ChangePlanResultSchema)
  change(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Body(new ZodPipe(ChangePlanRequestSchema)) body: ChangePlanRequest,
  ) {
    return this.subs.change(auth.userId, access.orgId!, access.isStaff, body);
  }

  @Post('subscription/cancel')
  @ApiOperation({ summary: 'Cancel at period end or immediately' })
  @HttpCode(200)
  @RequirePermission('plan.subscribe')
  @ApiZodBody(CancelSubscriptionRequestSchema)
  @ApiZodResponse(SubscriptionDtoSchema)
  cancel(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Body(new ZodPipe(CancelSubscriptionRequestSchema)) body: CancelSubscriptionRequest,
  ) {
    return this.subs.cancel(auth.userId, access.orgId!, access.isStaff, body);
  }

  @Get('credits')
  @RequirePermission(['plan.view', 'plan.subscribe', 'case.create'])
  @ApiOperation({ summary: 'Credit balance, next expiry and ledger (newest first)' })
  @ApiZodQuery(PaginationQuerySchema)
  @ApiZodResponse(CreditsSummarySchema)
  credits(
    @CurrentAccess() access: AccessContext,
    @Query(new ZodPipe(PaginationQuerySchema)) q: PageQ,
  ) {
    return this.subs.creditsSummary(access.orgId!, q);
  }

  @Get('invoices')
  @ApiOperation({ summary: "My organisation's invoices" })
  @RequirePermission(['payment.view', 'payment.pay'])
  @ApiZodQuery(PaginationQuerySchema)
  @ApiZodResponse(paginated(InvoiceDtoSchema))
  listInvoices(
    @CurrentAccess() access: AccessContext,
    @Query(new ZodPipe(PaginationQuerySchema)) q: PageQ,
  ) {
    return this.invoices.list({ ...q, organizationId: access.orgId! });
  }

  @Get('invoices/:id')
  @ApiOperation({ summary: 'Invoice detail' })
  @RequirePermission(['payment.view', 'payment.pay'])
  @ApiZodResponse(InvoiceDtoSchema)
  async invoice(@CurrentAccess() access: AccessContext, @Param('id') id: string) {
    return this.invoices.dto(await this.invoices.get(id, access.orgId));
  }

  @Get('invoices/:id/pdf')
  @ApiOperation({ summary: 'Invoice PDF (branded, GST/LUT)' })
  @RequirePermission(['payment.view', 'payment.pay'])
  @ApiProduces('application/pdf')
  @Header('cache-control', 'private, no-store')
  async invoicePdf(@CurrentAccess() access: AccessContext, @Param('id') id: string) {
    const i = await this.invoices.get(id, access.orgId);
    return pdf(await this.invoices.pdf(i), i.number);
  }

  @Get('payments/:id/receipt')
  @ApiOperation({ summary: 'Payment receipt PDF' })
  @RequirePermission(['payment.view', 'payment.pay'], 'payment')
  @ApiProduces('application/pdf')
  @Header('cache-control', 'private, no-store')
  async receipt(@CurrentAccess() access: AccessContext, @Param('id') id: string) {
    return pdf(await this.invoices.receipt(id, access.orgId), `receipt-${id}`);
  }
}

/** Unauthenticated marketing data (landing page pricing band). */
@ApiTags('public')
@Controller('public')
export class PublicBillingController {
  constructor(private readonly subs: SubscriptionsService) {}

  @Get('plans')
  @Public()
  @RateLimit({ limit: 60, windowSeconds: 60 })
  @Header('cache-control', 'public, max-age=300, stale-while-revalidate=600')
  @ApiOperation({
    summary: 'Active public plans (safe fields), priced in ?currency= when the plan offers it',
  })
  @ApiZodQuery(PublicPlansQuerySchema)
  @ApiZodResponse(z.array(PublicPlanDtoSchema))
  plans(
    @Query(new ZodPipe(PublicPlansQuerySchema))
    q: z.output<typeof PublicPlansQuerySchema>,
  ) {
    return this.subs.publicPlans(q.currency);
  }
}

@ApiTags('admin')
@ApiAuth()
@Controller('admin')
export class AdminBillingController {
  constructor(
    private readonly subs: SubscriptionsService,
    private readonly credits: CreditsService,
    private readonly invoices: InvoicesService,
  ) {}

  @Get('plans')
  @ApiOperation({ summary: 'All plans incl. inactive versions' })
  @RequirePermission(['plan.edit', 'plan.view'], 'platform')
  @ApiZodResponse(z.array(PlanDtoSchema))
  plans() {
    return this.subs.listPlans(null, true);
  }

  @Post('plans')
  @ApiOperation({ summary: 'Create a plan' })
  @RequirePermission('plan.edit', 'platform')
  @ApiZodBody(UpsertPlanRequestSchema)
  @ApiZodResponse(PlanDtoSchema)
  createPlan(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(UpsertPlanRequestSchema)) body: z.output<typeof UpsertPlanRequestSchema>,
  ) {
    return this.subs.upsertPlan(auth.userId, null, body);
  }

  @Put('plans/:code')
  @RequirePermission('plan.edit', 'platform')
  @ApiOperation({
    summary: 'Edit a plan (a new version when subscribers exist; they keep their terms)',
  })
  @ApiZodBody(UpsertPlanRequestSchema)
  @ApiZodResponse(PlanDtoSchema)
  putPlan(
    @CurrentAuth() auth: AuthContext,
    @Param('code') code: string,
    @Body(new ZodPipe(UpsertPlanRequestSchema)) body: z.output<typeof UpsertPlanRequestSchema>,
  ) {
    return this.subs.upsertPlan(auth.userId, code, body);
  }

  @Get('subscriptions')
  @ApiOperation({ summary: 'Subscriptions (optionally for one organisation)' })
  @RequirePermission(['plan.view', 'plan.edit'], 'platform')
  @ApiZodQuery(z.object({ organizationId: z.string().optional() }))
  @ApiZodResponse(z.array(SubscriptionDtoSchema))
  subscriptions(@Query('organizationId') organizationId?: string) {
    return this.subs.adminList(organizationId);
  }

  @Get('orgs/:orgId/credits')
  @ApiOperation({ summary: "An organisation's credit balance and ledger" })
  @RequirePermission(['plan.view', 'credit.adjust'], 'platform')
  @ApiZodQuery(PaginationQuerySchema)
  @ApiZodResponse(CreditsSummarySchema)
  orgCredits(@Param('orgId') orgId: string, @Query(new ZodPipe(PaginationQuerySchema)) q: PageQ) {
    return this.subs.creditsSummary(orgId, q);
  }

  @Post('orgs/:orgId/credits/adjust')
  @RequirePermission('credit.adjust', 'platform')
  @ApiOperation({
    summary:
      'Grant / remove credits (bonus flag, optional expiry, idempotency key); cannot overdraw',
  })
  @ApiZodBody(CreditAdjustRequestSchema)
  @ApiZodResponse(CreditLedgerEntryDtoSchema)
  async adjust(
    @CurrentAuth() auth: AuthContext,
    @Param('orgId') orgId: string,
    @Body(new ZodPipe(CreditAdjustRequestSchema)) body: z.output<typeof CreditAdjustRequestSchema>,
  ) {
    const r = await this.credits.adjust(orgId, auth.userId, body);
    return {
      id: r.id,
      type: r.type,
      amountCenti: r.amountCenti,
      caseId: r.caseId,
      caseReference: null,
      isBonus: r.isBonus,
      expiresAt: r.expiresAt?.toISOString() ?? null,
      reason: r.reason,
      createdAt: r.createdAt.toISOString(),
    };
  }

  @Post('subscriptions/renew-due')
  @HttpCode(200)
  @RequirePermission('plan.edit', 'platform')
  @ApiOperation({ summary: 'Run the renewal sweep now (also hourly)' })
  renewDue() {
    return this.subs.renewDue();
  }

  @Get('invoices')
  @ApiOperation({ summary: 'All invoices' })
  @RequirePermission('payment.view', 'platform')
  @ApiZodQuery(InvoiceListQuerySchema)
  @ApiZodResponse(paginated(InvoiceDtoSchema))
  listInvoices(
    @Query(new ZodPipe(InvoiceListQuerySchema)) q: z.output<typeof InvoiceListQuerySchema>,
  ) {
    return this.invoices.list(q);
  }

  @Get('invoices/:id')
  @ApiOperation({ summary: 'Invoice detail' })
  @RequirePermission('payment.view', 'platform')
  @ApiZodResponse(InvoiceDtoSchema)
  async invoice(@Param('id') id: string) {
    return this.invoices.dto(await this.invoices.get(id, null));
  }

  @Get('invoices/:id/pdf')
  @ApiOperation({ summary: 'Invoice PDF' })
  @RequirePermission('payment.view', 'platform')
  @ApiProduces('application/pdf')
  @Header('cache-control', 'private, no-store')
  async invoicePdf(@Param('id') id: string) {
    const i = await this.invoices.get(id, null);
    return pdf(await this.invoices.pdf(i), i.number);
  }

  @Get('payments/:id/receipt')
  @ApiOperation({ summary: 'Payment receipt PDF' })
  @RequirePermission('payment.view', 'platform')
  @ApiProduces('application/pdf')
  async receipt(@Param('id') id: string) {
    return pdf(await this.invoices.receipt(id, null), `receipt-${id}`);
  }
}
