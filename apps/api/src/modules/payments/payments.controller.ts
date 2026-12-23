import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
  type RawBodyRequest,
  Req,
} from '@nestjs/common';
import { RateLimit } from '../../common/throttle';
import { ApiExcludeEndpoint, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CaseDetailSchema,
  ConfirmPaymentRequestSchema,
  type ConfirmPaymentRequest,
  CreatePaymentRequestSchema,
  type CreatePaymentRequest,
  PaymentDtoSchema,
  PaymentRoutePreviewRequestSchema,
  PaymentRoutePreviewResponseSchema,
  PaymentRouteQuerySchema,
  PaymentRouteResponseSchema,
  AdminPaymentDtoSchema,
  AdminPaymentListQuerySchema,
  BankDetailsResponseSchema,
  paginated,
  ProofUploadRequestSchema,
  type ProofUploadRequest,
  ProofUploadResponseSchema,
  RefundDtoSchema,
  RefundRequestSchema,
  SubmitBankTransferRequestSchema,
  VerifyBankTransferRequestSchema,
} from '@dd/shared';
import { type z } from 'zod';
import type { Request } from 'express';
import { AppError } from '../../common/app-error';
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
import { ZodPipe } from '../../common/zod-validation.pipe';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { CasesService } from '../cases/cases.service';
import { PaymentsService } from './payments.service';

@ApiTags('payments')
@ApiAuth()
@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post()
  @RequirePermission('payment.pay')
  @ApiOperation({
    summary: 'Start paying approved cases (amount computed server-side)',
    description:
      'Provider omitted: payments.routing picks (INR -> Razorpay, else Stripe by default); locally the Test provider stands in for a provider without keys (never in production).',
  })
  @ApiZodBody(CreatePaymentRequestSchema)
  @ApiZodResponse(PaymentDtoSchema)
  create(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Body(new ZodPipe(CreatePaymentRequestSchema)) body: CreatePaymentRequest,
  ) {
    return this.payments.create(auth.userId, access, body);
  }

  @Get('route')
  @RequirePermission('payment.pay')
  @ApiOperation({
    summary:
      'Which provider a new payment in this currency uses (payments.routing; TEST simulates a provider without keys locally)',
  })
  @ApiZodQuery(PaymentRouteQuerySchema)
  @ApiZodResponse(PaymentRouteResponseSchema)
  route(
    @CurrentAccess() access: AccessContext,
    @Query(new ZodPipe(PaymentRouteQuerySchema)) q: z.output<typeof PaymentRouteQuerySchema>,
  ) {
    return this.payments.route(q.currency, access.orgId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Payment status' })
  @RequirePermission(['payment.pay', 'payment.verify', 'case.view'], 'payment')
  @ApiZodResponse(PaymentDtoSchema)
  get(@Param('id') id: string) {
    return this.payments.get(id);
  }

  @Post(':id/confirm')
  @HttpCode(200)
  @RequirePermission('payment.pay', 'payment')
  @ApiOperation({
    summary:
      'Confirm: Test -> paid; Razorpay -> verify checkout signature; bank transfer -> reference for verification',
  })
  @ApiZodBody(ConfirmPaymentRequestSchema)
  @ApiZodResponse(PaymentDtoSchema)
  confirm(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
    @Body(new ZodPipe(ConfirmPaymentRequestSchema)) body: ConfirmPaymentRequest,
  ) {
    return this.payments.confirm(auth.userId, id, access, body);
  }

  @Get(':id/bank-details')
  @RequirePermission('payment.pay', 'payment')
  @ApiOperation({
    summary: 'Account to transfer to (payments.bankAccounts by currency) + the reference to quote',
  })
  @ApiZodResponse(BankDetailsResponseSchema)
  bankDetails(@Param('id') id: string) {
    return this.payments.bankDetails(id);
  }

  @Post(':id/proof-upload')
  @RequirePermission('payment.pay', 'payment')
  @ApiOperation({ summary: 'Signed PUT URL for a transfer proof (JPEG/PNG/PDF, 10 MB)' })
  @ApiZodBody(ProofUploadRequestSchema)
  @ApiZodResponse(ProofUploadResponseSchema)
  proofUpload(
    @Param('id') id: string,
    @Body(new ZodPipe(ProofUploadRequestSchema)) body: ProofUploadRequest,
  ) {
    return this.payments.proofUpload(id, body);
  }

  @Post(':id/bank-transfer')
  @HttpCode(200)
  @RequirePermission('payment.pay', 'payment')
  @ApiOperation({
    summary: 'Submit the UTR (+ optional proof) -> PAYMENT_VERIFICATION until finance verifies',
  })
  @ApiZodBody(SubmitBankTransferRequestSchema)
  @ApiZodResponse(PaymentDtoSchema)
  submitBankTransfer(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
    @Body(new ZodPipe(SubmitBankTransferRequestSchema))
    body: z.output<typeof SubmitBankTransferRequestSchema>,
  ) {
    return this.payments.submitBankTransfer(auth.userId, id, access, body);
  }

  @Public()
  @RateLimit({ limit: 600, windowSeconds: 60 })
  @Post('webhooks/razorpay')
  @HttpCode(200)
  @ApiExcludeEndpoint()
  webhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers() headers: Record<string, string | undefined>,
  ) {
    if (!req.rawBody) throw new AppError('BAD_REQUEST', 'Missing body');
    return this.payments.webhook('RAZORPAY', req.rawBody.toString('utf8'), headers);
  }

  /** Stripe-Signature (t + v1 HMAC over the raw body), idempotent per event id. */
  @Public()
  @RateLimit({ limit: 600, windowSeconds: 60 })
  @Post('webhooks/stripe')
  @HttpCode(200)
  @ApiExcludeEndpoint()
  stripeWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers() headers: Record<string, string | undefined>,
  ) {
    if (!req.rawBody) throw new AppError('BAD_REQUEST', 'Missing body');
    return this.payments.webhook('STRIPE', req.rawBody.toString('utf8'), headers);
  }
}

@ApiTags('admin')
@ApiAuth()
@Controller('admin/payments')
export class AdminPaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get()
  @RequirePermission(['payment.view', 'payment.verify'], 'platform')
  @ApiOperation({
    summary:
      'Payments; status=VERIFYING is the bank-transfer verification queue, ORPHANED the orphan worklist',
  })
  @ApiZodQuery(AdminPaymentListQuerySchema)
  @ApiZodResponse(paginated(AdminPaymentDtoSchema))
  list(
    @Query(new ZodPipe(AdminPaymentListQuerySchema))
    q: z.output<typeof AdminPaymentListQuerySchema>,
  ) {
    return this.payments.adminList(q);
  }

  @Post('route-preview')
  @HttpCode(200)
  @RequirePermission(['config.view', 'config.edit'], 'platform')
  @ApiOperation({
    summary:
      'Which provider each currency would use now and why (saved payments.routing, or an unsaved draft)',
  })
  @ApiZodBody(PaymentRoutePreviewRequestSchema)
  @ApiZodResponse(PaymentRoutePreviewResponseSchema)
  routePreview(
    @Body(new ZodPipe(PaymentRoutePreviewRequestSchema))
    body: z.output<typeof PaymentRoutePreviewRequestSchema>,
  ) {
    return this.payments.previewRoutes(body);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Payment detail for finance (proof link, cases, refunds)' })
  @RequirePermission(['payment.view', 'payment.verify'], 'platform')
  @ApiZodResponse(AdminPaymentDtoSchema)
  get(@Param('id') id: string) {
    return this.payments.adminGet(id);
  }

  @Post(':id/verify')
  @HttpCode(200)
  @RequirePermission('payment.verify', 'platform')
  @ApiOperation({
    summary:
      'Bank transfer: VERIFY (-> PAID -> files released) or REJECT (-> awaiting payment, customer told)',
  })
  @ApiZodBody(VerifyBankTransferRequestSchema)
  @ApiZodResponse(AdminPaymentDtoSchema)
  verify(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
    @Body(new ZodPipe(VerifyBankTransferRequestSchema))
    body: z.output<typeof VerifyBankTransferRequestSchema>,
  ) {
    return this.payments.verifyBankTransfer(auth.userId, access.permissions, id, body);
  }

  @Post(':id/refunds')
  @RequirePermission('refund.issue', 'platform')
  @ApiOperation({
    summary: 'Full / partial refund through the original provider (role refund limit applies)',
  })
  @ApiZodBody(RefundRequestSchema)
  @ApiZodResponse(RefundDtoSchema)
  refund(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
    @Body(new ZodPipe(RefundRequestSchema)) body: z.output<typeof RefundRequestSchema>,
  ) {
    return this.payments.refund(auth.userId, access.permissions, id, body);
  }

  @Post('recover-orphans')
  @HttpCode(200)
  @RequirePermission('payment.verify', 'platform')
  @ApiOperation({ summary: 'Run orphan-payment recovery now (also runs hourly)' })
  recover() {
    return this.payments.recoverOrphans();
  }
}

/**
 * Local-development shortcut used by the mobile app's test-mode payment
 * screen: pays one AWAITING_PAYMENT case with the Test provider and returns
 * the updated case. 404 in production.
 */
@ApiTags('payments')
@ApiAuth()
@Controller('cases')
export class TestPaymentController {
  constructor(
    private readonly payments: PaymentsService,
    private readonly cases: CasesService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Post(':id/test-payment')
  @HttpCode(200)
  @RequirePermission('payment.pay', 'case')
  @ApiOperation({ summary: 'DEV ONLY: pay this case with the Test provider (create + confirm)' })
  @ApiZodResponse(CaseDetailSchema)
  async pay(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
  ) {
    if (this.config.isProduction) throw new AppError('NOT_FOUND', 'Not found');
    const p = await this.payments.create(auth.userId, access, { caseIds: [id], provider: 'TEST' });
    await this.payments.confirm(auth.userId, p.id, access, {});
    return this.cases.detail(id, auth.userId, access);
  }
}
