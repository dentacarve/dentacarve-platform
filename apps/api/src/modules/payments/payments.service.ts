/**
 * Payments (FR-110..FR-121). Amount and cases are taken from OUR rows,
 * never from the client (the earlier app payments lesson). Capture is idempotent: the
 * first capture moves cases to PAID -> FILES_RELEASED and fires capture hooks
 * (subscriptions activate, invoices are issued); repeats are no-ops.
 *
 * Providers: Razorpay (orders, checkout signature, webhooks, refunds,
 * subscriptions), Stripe (Phase 4: Checkout Sessions, session re-read on
 * return, signed webhooks, refunds, subscriptions via checkout), direct bank transfer (UTR + optional proof -> finance
 * verifies / rejects, the earlier app dqr flow) and the local Test provider.
 * Webhooks: raw-body HMAC, one WebhookEvent row per provider event id
 * (duplicates are acknowledged and ignored), always 2xx except a bad signature.
 */
import { randomUUID } from 'node:crypto';
import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { type Payment, type PaymentAllocation, Prisma, type Refund } from '@prisma/client';
import {
  type AdminPaymentDto,
  type BankDetailsResponse,
  type ConfirmPaymentRequest,
  type CreatePaymentRequest,
  formatMoney,
  money,
  type Paginated,
  type PaymentDto,
  type PaymentProviderCode,
  type PaymentRouteExplanation,
  type PaymentRoutePreviewRequest,
  type PaymentRoutePreviewResponse,
  type PaymentRouteResponse,
  type SettingValue,
  type ProofUploadRequest,
  type ProofUploadResponse,
  type RefundDto,
  refundLimitFor,
} from '@dd/shared';
import { AppError } from '../../common/app-error';
import { logger } from '../../common/logger';
import { type AccessContext } from '../../common/auth.decorators';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { PRISMA, type Db } from '../../db/prisma.module';
import {
  PAYMENT_PROVIDERS,
  type PaymentProvider,
  type ProviderPaymentEvent,
} from '../../infra/payments/payment-provider';
import { STORAGE, type Storage } from '../../infra/storage/storage';
import { AuditService } from '../audit/audit.service';
import { type Actor, SYSTEM, WorkflowService } from '../cases/workflow.service';
import { SettingsService } from '../config-centre/settings.service';
import { CronService } from '../internal/cron.service';
import { AnalyticsService } from '../analytics/analytics.service';
import { NotificationsService } from '../notifications/notifications.service';

type PaymentWithCases = Payment & { allocations: Pick<PaymentAllocation, 'caseId'>[] };
export type CapturedPayment = Payment & { allocations: PaymentAllocation[] };
export type CaptureHook = (p: CapturedPayment) => Promise<void>;
export type RefundHook = (r: Refund, p: Payment) => Promise<void>;
export type ProviderSubscriptionHook = (ev: ProviderPaymentEvent) => Promise<void>;

const PROOF_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'application/pdf': 'pdf',
};

function fmt(amountMinor: number, currency: string): string {
  try {
    return formatMoney(money(amountMinor, currency), 'en-IN');
  } catch {
    return `${currency} ${(amountMinor / 100).toFixed(2)}`;
  }
}

@Injectable()
export class PaymentsService implements OnModuleInit {
  private readonly captureHooks: { name: string; fn: CaptureHook }[] = [];
  private readonly refundHooks: { name: string; fn: RefundHook }[] = [];
  private readonly subscriptionHooks: ProviderSubscriptionHook[] = [];

  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    @Inject(PAYMENT_PROVIDERS) private readonly providers: Record<string, PaymentProvider>,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(STORAGE) private readonly storage: Storage,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
    private readonly workflow: WorkflowService,
    private readonly notifications: NotificationsService,
    private readonly cron: CronService,
    private readonly analytics: AnalyticsService,
  ) {}

  onModuleInit(): void {
    this.cron.register('payments.orphan-recovery', () => this.recoverOrphans());
  }

  onCaptured(name: string, fn: CaptureHook): void {
    this.captureHooks.push({ name, fn });
  }

  onRefunded(name: string, fn: RefundHook): void {
    this.refundHooks.push({ name, fn });
  }

  onProviderSubscriptionEvent(fn: ProviderSubscriptionHook): void {
    this.subscriptionHooks.push(fn);
  }

  /**
   * Phase 4 provider router (admin setting payments.routing): the first rule
   * matching the currency / org country wins, else the default provider
   * (default: INR -> Razorpay, everything else -> Stripe). A routed provider
   * that has no keys, can't charge the currency or is switched off in
   * payments.methods is simulated by TEST outside production (pay sheet shows
   * "test mode"), and falls back to bank transfer in production.
   * PAYMENT_PROVIDER (env) still forces one provider (tests, emergencies).
   */
  async route(currency: string, organizationId?: string | null): Promise<PaymentRouteResponse> {
    const org = organizationId
      ? await this.prisma.organization.findUnique({
          where: { id: organizationId },
          select: { countryCode: true },
        })
      : null;
    const scope = {
      COUNTRY: org?.countryCode ?? undefined,
      ORGANIZATION: organizationId ?? undefined,
    };
    const methods = (await this.settings.get('payments.methods', scope)) as string[];
    const cfg = await this.settings.get('payments.routing', scope);
    const { provider, routedProvider, simulated, bankTransfer } = this.explainRoute(
      currency,
      org?.countryCode ?? null,
      cfg,
      methods,
    );
    return { provider, routedProvider, simulated, bankTransfer };
  }

  /**
   * The routing decision with its reasons (pure apart from provider config):
   * shared by GET /payments/route and the admin preview, so the admin page
   * explains exactly what customers get.
   */
  explainRoute(
    currency: string,
    country: string | null,
    cfg: SettingValue<'payments.routing'>,
    methods: string[],
  ): PaymentRouteExplanation {
    const bankTransfer = methods.includes('BANK_TRANSFER');
    const name = (p: string) =>
      p === 'BANK_TRANSFER' ? 'bank transfer' : p.charAt(0) + p.slice(1).toLowerCase();
    if (this.config.PAYMENT_PROVIDER) {
      const forced = this.config.PAYMENT_PROVIDER.toUpperCase() as PaymentProviderCode;
      return {
        currency,
        provider: forced,
        routedProvider: forced,
        simulated: false,
        bankTransfer,
        matchedRule: null,
        checks: { configured: true, supportsCurrency: true, enabled: true },
        reason: `PAYMENT_PROVIDER=${forced.toLowerCase()} is set on the API, so every payment uses ${name(forced)} (rules ignored).`,
      };
    }
    const idx = cfg.rules.findIndex(
      (r) => (!r.currency || r.currency === currency) && (!r.country || r.country === country),
    );
    const rule = idx >= 0 ? cfg.rules[idx] : undefined;
    const routed = (rule?.provider ?? cfg.defaultProvider) as PaymentProviderCode;
    const why = rule
      ? `Rule ${idx + 1} (${[rule.currency, rule.country].filter(Boolean).join(' + ') || 'any'}) → ${name(routed)}`
      : `No rule matches, so the default → ${name(routed)}`;
    const impl = this.providers[routed];
    const checks = {
      configured: routed === 'BANK_TRANSFER' || Boolean(impl?.isConfigured()),
      supportsCurrency: !impl?.supportsCurrency || impl.supportsCurrency(currency),
      enabled: methods.includes(routed),
    };
    const base = {
      currency,
      routedProvider: routed,
      bankTransfer,
      matchedRule: rule ? idx : null,
      checks,
    };
    if (checks.configured && checks.supportsCurrency && checks.enabled)
      return { ...base, provider: routed, simulated: false, reason: `${why}.` };
    const problem = !checks.configured
      ? `${name(routed)} has no keys on the API`
      : !checks.supportsCurrency
        ? `${name(routed)} can't charge ${currency}`
        : `${name(routed)} is switched off in payments.methods`;
    if (!this.config.isProduction)
      return {
        ...base,
        provider: 'TEST',
        simulated: true,
        reason: `${why}; ${problem}, so the test provider stands in (local only).`,
      };
    if (cfg.fallbackToBankTransfer && bankTransfer)
      return {
        ...base,
        provider: 'BANK_TRANSFER',
        simulated: false,
        reason: `${why}; ${problem}, so customers pay by bank transfer (fallback on).`,
      };
    return {
      ...base,
      provider: routed,
      simulated: false,
      reason: `${why}; ${problem} and the bank-transfer fallback is off, so payments will fail.`,
    };
  }

  /** Admin: what each currency would use now, for the saved routing or an unsaved draft. */
  async previewRoutes(body: PaymentRoutePreviewRequest): Promise<PaymentRoutePreviewResponse> {
    const scope = { COUNTRY: body.country };
    const methods = (await this.settings.get('payments.methods', scope)) as string[];
    const cfg = body.routing ?? (await this.settings.get('payments.routing', scope));
    return {
      forcedProvider: this.config.PAYMENT_PROVIDER
        ? (this.config.PAYMENT_PROVIDER.toUpperCase() as PaymentProviderCode)
        : null,
      production: this.config.isProduction,
      items: body.currencies.map((c) => this.explainRoute(c, body.country ?? null, cfg, methods)),
    };
  }

  /** Provider a new payment uses when the client doesn't pick one. */
  async defaultProvider(
    currency: string,
    organizationId?: string | null,
  ): Promise<PaymentProviderCode> {
    return (await this.route(currency, organizationId)).provider;
  }

  async cancelProviderSubscription(
    code: PaymentProviderCode,
    providerSubscriptionId: string,
    atCycleEnd: boolean,
  ): Promise<void> {
    const p = this.providers[code];
    if (p?.isConfigured() && p.cancelSubscription)
      await p.cancelSubscription(providerSubscriptionId, atCycleEnd);
  }

  provider(code: PaymentProviderCode): PaymentProvider {
    const p = this.providers[code];
    if (!p || !p.isConfigured())
      throw new AppError('SERVICE_UNAVAILABLE', `${code} payments are not available`);
    return p;
  }

  dto(p: PaymentWithCases): PaymentDto {
    const meta = (p.metadata ?? {}) as { clientPayload?: Record<string, unknown> };
    return {
      id: p.id,
      provider: p.provider,
      status: p.status,
      amountMinor: p.amountMinor,
      currency: p.currency,
      caseIds: p.allocations.map((a) => a.caseId).filter((x): x is string => Boolean(x)),
      clientPayload: meta.clientPayload ?? {},
      createdAt: p.createdAt.toISOString(),
      confirmedAt: p.confirmedAt?.toISOString() ?? null,
    };
  }

  private async checkMethod(
    code: PaymentProviderCode,
    orgId: string,
    planCode?: string,
  ): Promise<void> {
    if (code === 'TEST') return;
    const org = await this.prisma.organization.findUniqueOrThrow({ where: { id: orgId } });
    const methods = await this.settings.get('payments.methods', {
      COUNTRY: org.countryCode,
      ORGANIZATION: orgId,
      PLAN: planCode,
    });
    if (!(methods as string[]).includes(code))
      throw new AppError('FORBIDDEN', `${code} is not enabled for this organisation`);
  }

  /** Create our Payment row, then the provider order. Shared by case and subscription payments. */
  async createRecord(input: {
    organizationId: string;
    userId: string | null;
    provider: PaymentProviderCode;
    amountMinor: number;
    currency: string;
    /** CREDITS_TOPUP: Phase 4 credit packs (granted by the top-up capture hook). */
    purpose: 'CASES' | 'SUBSCRIPTION' | 'CREDITS_TOPUP';
    subscriptionId?: string;
    allocations?: { caseId: string; amountMinor: number }[];
    notes?: Record<string, string>;
    planCode?: string;
    /** Use a provider subscription instead of an order (Razorpay recurring). */
    providerSubscription?: { providerPlanId: string; totalCount: number };
    /** Start the provider subscription from checkout (Stripe mode=subscription). */
    recurring?: { providerPlanId: string };
    /** Line description on hosted checkout pages (no PHI). */
    description?: string;
    /** Stored on Payment.metadata for capture hooks (e.g. a plan change to apply). */
    extra?: Record<string, unknown>;
  }): Promise<PaymentDto> {
    if (input.amountMinor <= 0) throw new AppError('PRECONDITION_FAILED', 'Nothing to pay');
    await this.checkMethod(input.provider, input.organizationId, input.planCode);
    const provider = this.provider(input.provider);
    if (provider.supportsCurrency && !provider.supportsCurrency(input.currency))
      throw new AppError('UNPROCESSABLE', `${input.provider} cannot charge ${input.currency}`);
    const payment = await this.prisma.payment.create({
      data: {
        organizationId: input.organizationId,
        provider: input.provider,
        amountMinor: input.amountMinor,
        currency: input.currency,
        status: 'CREATED',
        purpose: input.purpose,
        subscriptionId: input.subscriptionId ?? null,
        idempotencyKey: `pay_${randomUUID()}`,
        allocations: input.allocations?.length ? { create: input.allocations } : undefined,
      },
    });
    let providerOrderId: string | null = null;
    let clientPayload: Record<string, unknown>;
    try {
      if (input.providerSubscription && provider.createSubscription && input.subscriptionId) {
        const s = await provider.createSubscription({
          subscriptionId: input.subscriptionId,
          providerPlanId: input.providerSubscription.providerPlanId,
          totalCount: input.providerSubscription.totalCount,
          notes: { paymentId: payment.id },
        });
        await this.prisma.subscription.update({
          where: { id: input.subscriptionId },
          data: { provider: input.provider, providerRef: s.providerSubscriptionId },
        });
        clientPayload = s.clientPayload;
      } else {
        const created = await provider.createPayment({
          paymentId: payment.id,
          amountMinor: input.amountMinor,
          currency: input.currency,
          notes: input.notes,
          description: input.description,
          recurring:
            input.recurring && input.subscriptionId && provider.recurringViaCheckout
              ? { ...input.recurring, subscriptionId: input.subscriptionId }
              : undefined,
        });
        providerOrderId = created.providerOrderId ?? null;
        clientPayload = created.clientPayload;
        if (input.provider === 'TEST') {
          // Pay sheet shows which provider TEST stands in for (e.g. "Stripe — test mode").
          const r = await this.route(input.currency, input.organizationId).catch(() => null);
          clientPayload = { ...clientPayload, simulates: r?.simulated ? r.routedProvider : null };
        }
      }
    } catch (e) {
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: { status: 'FAILED', metadata: { error: (e as Error).message.slice(0, 300) } },
      });
      if (e instanceof AppError && e.code === 'UNPROCESSABLE') throw e;
      throw new AppError('SERVICE_UNAVAILABLE', 'The payment provider is unavailable — try again');
    }
    const updated = await this.prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: 'PENDING',
        providerOrderId,
        metadata: { ...(input.extra ?? {}), clientPayload } as Prisma.InputJsonValue,
      },
      include: { allocations: { select: { caseId: true } } },
    });
    await this.audit.record({
      action: 'payment.created',
      entityType: 'Payment',
      entityId: payment.id,
      actorUserId: input.userId,
      onBehalfOfOrgId: input.organizationId,
      after: {
        provider: input.provider,
        purpose: input.purpose,
        amountMinor: input.amountMinor,
        currency: input.currency,
        notes: input.notes ?? null,
      },
    });
    return this.dto(updated);
  }

  async create(
    userId: string,
    access: AccessContext,
    body: CreatePaymentRequest,
  ): Promise<PaymentDto> {
    const orgId = access.orgId!;
    const ids = [...new Set(body.caseIds)];
    const cases = await this.prisma.case.findMany({
      where: { id: { in: ids }, organizationId: orgId },
    });
    if (cases.length !== ids.length)
      throw new AppError('NOT_FOUND', 'One or more cases were not found');
    for (const c of cases)
      if (c.status !== 'AWAITING_PAYMENT')
        throw new AppError(
          'PRECONDITION_FAILED',
          `Case ${c.reference} is not awaiting payment (${c.status})`,
        );
    const open = await this.prisma.paymentAllocation.findFirst({
      where: { caseId: { in: ids }, payment: { status: 'VERIFYING' } },
      select: { payment: { select: { id: true } } },
    });
    if (open) throw new AppError('CONFLICT', 'A bank transfer for these cases is being verified');
    const currencies = new Set(cases.map((c) => c.currency));
    if (currencies.size !== 1)
      throw new AppError('VALIDATION_FAILED', 'Pay cases of one currency at a time');
    const currency = cases[0]!.currency!;
    const amountMinor = cases.reduce((s, c) => s + (c.amountMinor ?? 0), 0);
    return this.createRecord({
      organizationId: orgId,
      userId,
      provider: body.provider ?? (await this.defaultProvider(currency, orgId)),
      amountMinor,
      currency,
      purpose: 'CASES',
      description: `Dental CAD design — ${cases.map((c) => c.reference).join(', ')}`.slice(0, 200),
      allocations: cases.map((c) => ({ caseId: c.id, amountMinor: c.amountMinor ?? 0 })),
      notes: { cases: cases.map((c) => c.reference).join(',') },
    });
  }

  async get(paymentId: string): Promise<PaymentDto> {
    const p = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { allocations: { select: { caseId: true } } },
    });
    if (!p) throw new AppError('NOT_FOUND', 'Payment not found');
    return this.dto(p);
  }

  async confirm(
    userId: string,
    paymentId: string,
    access: AccessContext,
    body: ConfirmPaymentRequest,
  ): Promise<PaymentDto> {
    const p = await this.prisma.payment.findUniqueOrThrow({
      where: { id: paymentId },
      include: { allocations: { select: { caseId: true } } },
    });
    if (p.status === 'CAPTURED') return this.dto(p);
    if (p.provider === 'BANK_TRANSFER') {
      if (!body.reference)
        throw new AppError('VALIDATION_FAILED', 'Enter the transfer reference (UTR)', [
          { path: 'reference', message: 'Required' },
        ]);
      return this.submitBankTransfer(userId, paymentId, access, { reference: body.reference });
    }
    if (!['PENDING', 'CREATED'].includes(p.status))
      throw new AppError('PRECONDITION_FAILED', `Payment is ${p.status}`);
    const provider = this.provider(p.provider as PaymentProviderCode);
    if (p.provider === 'TEST') {
      await this.capture(
        p.id,
        { providerRef: `test_pay_${randomUUID().slice(0, 12)}`, method: 'test' },
        {
          userId,
          permissions: access.permissions,
          system: true,
        },
      );
    } else if (p.provider === 'RAZORPAY') {
      const payload = body.providerPayload ?? {};
      let matches =
        payload.razorpay_order_id !== undefined && payload.razorpay_order_id === p.providerOrderId;
      if (payload.razorpay_subscription_id && p.subscriptionId) {
        const sub = await this.prisma.subscription.findUnique({ where: { id: p.subscriptionId } });
        matches = sub?.providerRef === payload.razorpay_subscription_id;
      }
      if (!matches || !provider.verifyClientConfirmation(payload))
        throw new AppError('BAD_REQUEST', 'Payment confirmation could not be verified');
      await this.capture(
        p.id,
        { providerRef: payload.razorpay_payment_id ?? null, method: 'razorpay' },
        SYSTEM,
      );
    } else if (p.provider === 'STRIPE') {
      // The return redirect proves nothing: re-read the Checkout Session server-side.
      const sessionId = body.providerPayload?.stripe_session_id;
      if (!p.providerOrderId || (sessionId && sessionId !== p.providerOrderId))
        throw new AppError('BAD_REQUEST', 'Payment confirmation could not be verified');
      if (!provider.fetchOrderCaptures)
        throw new AppError('SERVICE_UNAVAILABLE', 'Stripe confirmation is unavailable');
      const caps = await provider.fetchOrderCaptures(p.providerOrderId);
      const hit = caps.find((c) => c.amountMinor === p.amountMinor && c.currency === p.currency);
      // Not paid yet (async methods, closed tab): stays PENDING; the webhook settles it.
      if (!hit) return this.dto(p);
      await this.capture(p.id, { providerRef: hit.providerPaymentId, method: 'stripe' }, SYSTEM);
      if (hit.providerSubscriptionId)
        await this.linkProviderSubscription(p.id, p.provider, hit.providerSubscriptionId);
    }
    await this.audit.record({
      action: 'payment.confirmed',
      entityType: 'Payment',
      entityId: p.id,
      actorUserId: userId,
      onBehalfOfOrgId: p.organizationId,
      after: { provider: p.provider },
    });
    return this.get(p.id);
  }

  // ── bank transfer (the earlier app dqr-* flow) ─────────────────────────────────

  async bankDetails(paymentId: string): Promise<BankDetailsResponse> {
    const p = await this.prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
    if (p.provider !== 'BANK_TRANSFER')
      throw new AppError('PRECONDITION_FAILED', 'Not a bank transfer payment');
    const accounts = await this.settings.get('payments.bankAccounts');
    const acc = accounts[p.currency];
    if (!acc) throw new AppError('UNPROCESSABLE', `No bank account configured for ${p.currency}`);
    return { currency: p.currency, ...acc, reference: p.id, amountMinor: p.amountMinor };
  }

  private proofPrefix(p: Payment): string {
    return `org/${p.organizationId}/payments/${p.id}/proof/`;
  }

  async proofUpload(paymentId: string, body: ProofUploadRequest): Promise<ProofUploadResponse> {
    const p = await this.prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
    if (p.provider !== 'BANK_TRANSFER' || !['CREATED', 'PENDING'].includes(p.status))
      throw new AppError('PRECONDITION_FAILED', 'Proof can only be added to an open bank transfer');
    const key = `${this.proofPrefix(p)}${randomUUID().replace(/-/g, '')}.${PROOF_EXT[body.contentType]}`;
    const ttl = 15 * 60;
    return {
      uploadUrl: await this.storage.presignPut({
        key,
        contentType: body.contentType,
        expiresInSeconds: ttl,
      }),
      proofKey: key,
      expiresAt: new Date(Date.now() + ttl * 1000).toISOString(),
      headers: { 'content-type': body.contentType },
    };
  }

  async submitBankTransfer(
    userId: string,
    paymentId: string,
    access: AccessContext,
    body: { reference: string; proofKey?: string; paidAt?: Date; note?: string },
  ): Promise<PaymentDto> {
    const p = await this.prisma.payment.findUniqueOrThrow({
      where: { id: paymentId },
      include: {
        allocations: { select: { caseId: true } },
        organization: { select: { displayName: true } },
      },
    });
    if (p.provider !== 'BANK_TRANSFER')
      throw new AppError('PRECONDITION_FAILED', 'Not a bank transfer payment');
    if (p.status === 'VERIFYING' && p.providerRef === body.reference.trim()) return this.dto(p);
    if (!['CREATED', 'PENDING'].includes(p.status))
      throw new AppError('PRECONDITION_FAILED', `Payment is ${p.status}`);
    const reference = body.reference.trim().toUpperCase();
    if (body.proofKey) {
      if (!body.proofKey.startsWith(this.proofPrefix(p)))
        throw new AppError('VALIDATION_FAILED', 'Unknown proof file', [
          { path: 'proofKey', message: 'Not for this payment' },
        ]);
      if (!(await this.storage.head(body.proofKey)))
        throw new AppError('UNPROCESSABLE', 'Upload the proof file first');
    }
    // Pre-check keeps the common duplicate quiet; the unique index still guards the race.
    if (
      await this.prisma.payment.findFirst({
        where: { provider: 'BANK_TRANSFER', providerRef: reference, id: { not: p.id } },
        select: { id: true },
      })
    )
      throw new AppError('CONFLICT', 'This UTR was already submitted for another payment');
    try {
      await this.prisma.payment.update({
        where: { id: p.id },
        data: {
          status: 'VERIFYING',
          providerRef: reference,
          proofStorageKey: body.proofKey ?? null,
          rejectedReason: null,
          method: 'bank_transfer',
          metadata: {
            ...((p.metadata as object) ?? {}),
            submittedAt: new Date().toISOString(),
            paidAt: body.paidAt?.toISOString() ?? null,
            note: body.note ?? null,
          } as Prisma.InputJsonValue,
        },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
        throw new AppError(
          'CONFLICT',
          'This transfer reference was already used for another payment',
        );
      throw e;
    }
    for (const a of p.allocations)
      if (a.caseId)
        await this.workflow
          .transition(
            a.caseId,
            'PAYMENT_VERIFICATION',
            { userId, permissions: access.permissions },
            {
              note: 'Bank transfer reference submitted',
            },
          )
          .catch(() => undefined);
    await this.audit.record({
      action: 'payment.bank_transfer.submitted',
      entityType: 'Payment',
      entityId: p.id,
      actorUserId: userId,
      onBehalfOfOrgId: p.organizationId,
      after: { reference, proof: Boolean(body.proofKey) },
    });
    const finance = await this.prisma.membership.findMany({
      where: {
        status: 'ACTIVE',
        organization: { isInternal: true },
        role: { code: { in: ['FINANCE'] } },
      },
      select: { userId: true },
      take: 50,
    });
    await this.notifications.notifyUsers(
      finance.map((f) => f.userId),
      'BANK_TRANSFER_SUBMITTED',
      { orgName: p.organization.displayName, amount: fmt(p.amountMinor, p.currency), reference },
      { organizationId: p.organizationId, data: { paymentId: p.id } },
    );
    return this.get(p.id);
  }

  /** Finance decision on a VERIFYING bank transfer. */
  async verifyBankTransfer(
    actorId: string,
    perms: Set<string>,
    paymentId: string,
    body: {
      decision: 'VERIFY' | 'REJECT';
      receivedMinor?: number;
      force: boolean;
      reason?: string;
    },
  ): Promise<AdminPaymentDto> {
    const p = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { allocations: true },
    });
    if (!p) throw new AppError('NOT_FOUND', 'Payment not found');
    if (p.provider !== 'BANK_TRANSFER')
      throw new AppError('PRECONDITION_FAILED', 'Not a bank transfer');
    if (p.status === 'CAPTURED' && body.decision === 'VERIFY') return this.adminGet(p.id);
    if (p.status !== 'VERIFYING')
      throw new AppError('PRECONDITION_FAILED', `Payment is ${p.status}`);
    if (body.decision === 'VERIFY') {
      const mismatch = body.receivedMinor !== undefined && body.receivedMinor !== p.amountMinor;
      if (mismatch && !body.force)
        throw new AppError(
          'UNPROCESSABLE',
          'Received amount differs from the amount due — use force with a reason',
          {
            amountMinor: p.amountMinor,
            receivedMinor: body.receivedMinor,
          },
        );
      if (body.force && !body.reason)
        throw new AppError('VALIDATION_FAILED', 'A reason is required to force');
      await this.audit.record({
        action: body.force
          ? 'payment.bank_transfer.force_verified'
          : 'payment.bank_transfer.verified',
        entityType: 'Payment',
        entityId: p.id,
        actorUserId: actorId,
        onBehalfOfOrgId: p.organizationId,
        after: {
          reference: p.providerRef,
          amountMinor: p.amountMinor,
          receivedMinor: body.receivedMinor ?? null,
        },
        reason: body.reason ?? null,
      });
      await this.capture(
        p.id,
        { providerRef: p.providerRef, method: 'bank_transfer' },
        { userId: actorId, permissions: perms },
      );
    } else {
      if (!body.reason) throw new AppError('VALIDATION_FAILED', 'A reason is required to reject');
      await this.prisma.payment.update({
        where: { id: p.id },
        // back to PENDING so the customer can resubmit a correct reference; the old one is kept in metadata
        data: {
          status: 'PENDING',
          providerRef: null,
          rejectedReason: body.reason,
          verifiedById: actorId,
          verifiedAt: new Date(),
          metadata: {
            ...((p.metadata as object) ?? {}),
            rejectedRefs: [
              ...((p.metadata as { rejectedRefs?: string[] })?.rejectedRefs ?? []),
              p.providerRef,
            ],
          } as Prisma.InputJsonValue,
        },
      });
      for (const a of p.allocations)
        if (a.caseId)
          await this.workflow
            .transition(
              a.caseId,
              'AWAITING_PAYMENT',
              { userId: actorId, permissions: perms },
              {
                reasonCode: 'PAYMENT_NOT_RECEIVED',
                note: body.reason,
                expectFrom: 'PAYMENT_VERIFICATION',
              },
            )
            .catch((e: unknown) =>
              logger().event(
                'warn',
                'case not moved back',
                { caseId: a.caseId, error: (e as Error).message },
                'Payments',
              ),
            );
      await this.audit.record({
        action: 'payment.bank_transfer.rejected',
        entityType: 'Payment',
        entityId: p.id,
        actorUserId: actorId,
        onBehalfOfOrgId: p.organizationId,
        before: { reference: p.providerRef },
        reason: body.reason,
      });
      const payers = await this.prisma.membership.findMany({
        where: {
          organizationId: p.organizationId,
          status: 'ACTIVE',
          role: { permissions: { some: { permission: { code: 'payment.pay' } } } },
        },
        select: { userId: true },
      });
      await this.notifications.notifyUsers(
        payers.map((m) => m.userId),
        'PAYMENT_REJECTED',
        { amount: fmt(p.amountMinor, p.currency), reason: body.reason },
        { organizationId: p.organizationId, data: { paymentId: p.id } },
      );
    }
    return this.adminGet(p.id);
  }

  // ── capture ───────────────────────────────────────────────────────

  /** Idempotent capture: only the first caller moves the cases and fires hooks. */
  async capture(
    paymentId: string,
    info: { providerRef?: string | null; method?: string },
    actor: Actor,
  ): Promise<void> {
    const r = await this.prisma.payment.updateMany({
      where: { id: paymentId, status: { notIn: ['CAPTURED', 'REFUNDED'] } },
      data: {
        status: 'CAPTURED',
        confirmedAt: new Date(),
        providerRef: info.providerRef ?? undefined,
        method: info.method ?? undefined,
        verifiedById: actor.userId ?? undefined,
        verifiedAt: actor.userId ? new Date() : undefined,
      },
    });
    if (r.count === 0) return;
    const p = await this.prisma.payment.findUniqueOrThrow({
      where: { id: paymentId },
      include: { allocations: true },
    });
    await this.audit.record({
      action: 'payment.captured',
      entityType: 'Payment',
      entityId: p.id,
      actorUserId: actor.userId,
      actorType: actor.userId ? 'USER' : 'SYSTEM',
      onBehalfOfOrgId: p.organizationId,
      after: {
        amountMinor: p.amountMinor,
        currency: p.currency,
        providerRef: p.providerRef,
        purpose: p.purpose,
      },
    });
    // Event layer: the capture is the purchase conversion (updateMany above makes it once-only).
    const payer = await this.prisma.auditLog.findFirst({
      where: { entityType: 'Payment', entityId: p.id, action: 'payment.created' },
      select: { actorUserId: true },
    });
    await this.analytics.emit(
      'payment_captured',
      {
        payment_id: p.id,
        provider: p.provider,
        ...(p.method ? { method: p.method } : {}),
        purpose: p.purpose,
        value_minor: p.amountMinor,
        currency: p.currency,
      },
      { userId: payer?.actorUserId ?? null, orgId: p.organizationId, key: p.id },
    );
    for (const a of p.allocations) {
      if (!a.caseId) continue;
      const c = await this.prisma.case.findUniqueOrThrow({ where: { id: a.caseId } });
      const by: Actor =
        c.status === 'PAYMENT_VERIFICATION'
          ? { userId: actor.userId, permissions: ['payment.verify'] }
          : SYSTEM;
      try {
        await this.workflow.transition(c.id, 'PAID', by, { note: `Payment ${p.id}` });
        await this.workflow.autoAdvance(c.id);
      } catch (e) {
        logger().event(
          'error',
          'paid case could not advance',
          { caseId: c.id, paymentId, error: (e as Error).message },
          'Payments',
        );
      }
    }
    for (const h of this.captureHooks) {
      try {
        await h.fn(p);
      } catch (e) {
        logger().event(
          'error',
          'capture hook failed',
          { hook: h.name, paymentId, error: (e as Error).message },
          'Payments',
        );
      }
    }
  }

  // ── webhooks ──────────────────────────────────────────────────────

  async webhook(
    code: PaymentProviderCode,
    rawBody: string,
    headers: Record<string, string | undefined>,
  ): Promise<{ ok: true; duplicate?: boolean }> {
    const provider = this.providers[code];
    const verifiable = provider?.isWebhookConfigured
      ? provider.isWebhookConfigured()
      : provider?.isConfigured();
    if (!provider || !verifiable) throw new AppError('NOT_FOUND', 'Not found');
    const ev = provider.parseWebhook(rawBody, headers);
    if (!ev) throw new AppError('UNAUTHENTICATED', 'Invalid signature');
    // Idempotency: one row per provider event id. A retried delivery of a processed event is a no-op.
    let rowId: string;
    const seen = await this.prisma.webhookEvent.findUnique({
      where: { provider_eventId: { provider: code, eventId: ev.eventId } },
    });
    if (seen && (seen.status === 'PROCESSED' || seen.status === 'IGNORED'))
      return { ok: true, duplicate: true };
    try {
      rowId = seen
        ? seen.id
        : (
            await this.prisma.webhookEvent.create({
              data: { provider: code, eventId: ev.eventId, type: ev.type, status: 'RECEIVED' },
              select: { id: true },
            })
          ).id;
    } catch (e) {
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')) throw e;
      const prior = await this.prisma.webhookEvent.findUniqueOrThrow({
        where: { provider_eventId: { provider: code, eventId: ev.eventId } },
      });
      if (prior.status === 'PROCESSED' || prior.status === 'IGNORED')
        return { ok: true, duplicate: true };
      rowId = prior.id; // a failed/in-flight earlier attempt: process again (handlers are idempotent)
    }
    try {
      const handled = await this.applyEvent(ev);
      await this.prisma.webhookEvent.update({
        where: { id: rowId },
        data: { status: handled ? 'PROCESSED' : 'IGNORED', processedAt: new Date(), error: null },
      });
    } catch (e) {
      // Still 2xx (the earlier app rule): Razorpay would retry forever; the orphan cron + admin worklist recover.
      await this.prisma.webhookEvent.update({
        where: { id: rowId },
        data: { status: 'FAILED', error: (e as Error).message.slice(0, 500) },
      });
      logger().event(
        'error',
        'webhook processing failed',
        { eventId: ev.eventId, type: ev.type, error: (e as Error).message },
        'Payments',
      );
    }
    return { ok: true };
  }

  /** Returns false when the event is not one we act on. */
  private async applyEvent(ev: ProviderPaymentEvent): Promise<boolean> {
    if (ev.type.startsWith('subscription.')) {
      if (ev.type === 'subscription.charged' && ev.providerSubscriptionId && ev.providerPaymentId) {
        const sub = await this.prisma.subscription.findFirst({
          where: { providerRef: ev.providerSubscriptionId },
        });
        if (sub) {
          const method = ev.provider.toLowerCase();
          const key =
            ev.provider === 'RAZORPAY'
              ? `rzp_${ev.providerPaymentId}`
              : `${method}_${ev.providerPaymentId}`;
          const open = ev.renewal
            ? null
            : await this.prisma.payment.findFirst({
                where: { subscriptionId: sub.id, status: { in: ['CREATED', 'PENDING'] } },
                orderBy: { createdAt: 'desc' },
              });
          if (open) {
            await this.capture(open.id, { providerRef: ev.providerPaymentId, method }, SYSTEM);
          } else {
            // renewal charge: record it, then let the subscription hook extend the period
            const p = await this.prisma.payment.upsert({
              where: { idempotencyKey: key },
              update: {},
              create: {
                organizationId: sub.organizationId,
                provider: ev.provider,
                providerRef: null,
                amountMinor: ev.amountMinor ?? 0,
                currency: ev.currency ?? 'INR',
                status: 'PENDING',
                purpose: 'SUBSCRIPTION',
                subscriptionId: sub.id,
                idempotencyKey: key,
                metadata: { renewal: true },
              },
            });
            await this.capture(p.id, { providerRef: ev.providerPaymentId, method }, SYSTEM);
          }
        }
      }
      for (const h of this.subscriptionHooks) await h(ev);
      return true;
    }
    if (ev.type.startsWith('refund.')) {
      if (!ev.providerRefundId) return false;
      const r = await this.prisma.refund.findFirst({
        where: { providerRefundId: ev.providerRefundId },
      });
      if (!r) return false;
      if (ev.status === 'REFUNDED' && r.status !== 'PROCESSED')
        await this.prisma.refund.update({ where: { id: r.id }, data: { status: 'PROCESSED' } });
      if (ev.type === 'refund.failed')
        await this.prisma.refund.update({ where: { id: r.id }, data: { status: 'FAILED' } });
      return true;
    }
    if (!ev.type.startsWith('payment.') && !ev.type.startsWith('order.')) return false;
    const p = ev.providerOrderId
      ? await this.prisma.payment.findFirst({
          where: { provider: ev.provider, providerOrderId: ev.providerOrderId },
        })
      : null;
    if (!p) {
      if (ev.status === 'CAPTURED' && ev.providerPaymentId) await this.recordOrphan(ev);
      return ev.status === 'CAPTURED';
    }
    if (ev.status === 'CAPTURED') {
      if (
        ev.amountMinor !== undefined &&
        (ev.amountMinor !== p.amountMinor || (ev.currency && ev.currency !== p.currency))
      ) {
        logger().event(
          'error',
          'webhook amount mismatch — not capturing',
          { paymentId: p.id, expected: p.amountMinor, got: ev.amountMinor },
          'Payments',
        );
        await this.prisma.payment.update({
          where: { id: p.id },
          data: {
            status: 'VERIFYING',
            metadata: {
              ...((p.metadata as object) ?? {}),
              mismatch: { got: ev.amountMinor, currency: ev.currency },
            } as Prisma.InputJsonValue,
          },
        });
        return true;
      }
      await this.capture(
        p.id,
        { providerRef: ev.providerPaymentId, method: ev.provider.toLowerCase() },
        SYSTEM,
      );
      if (ev.providerSubscriptionId)
        await this.linkProviderSubscription(p.id, ev.provider, ev.providerSubscriptionId);
      return true;
    }
    if (ev.status === 'FAILED' && !['CAPTURED', 'REFUNDED', 'VERIFYING'].includes(p.status)) {
      await this.prisma.payment.update({ where: { id: p.id }, data: { status: 'FAILED' } });
      return true;
    }
    return false;
  }

  /**
   * Stripe starts the provider subscription inside checkout, so its id is only
   * known once the first payment lands: stamp it on our Subscription so later
   * renewal / cancellation webhooks find it. Idempotent.
   */
  private async linkProviderSubscription(
    paymentId: string,
    provider: string,
    providerSubscriptionId: string,
  ): Promise<void> {
    const p = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      select: { subscriptionId: true },
    });
    if (!p?.subscriptionId) return;
    await this.prisma.subscription.updateMany({
      where: {
        id: p.subscriptionId,
        OR: [{ providerRef: null }, { providerRef: { not: providerSubscriptionId } }],
      },
      data: { provider, providerRef: providerSubscriptionId },
    });
  }

  /** Captured money we can't match: an ORPHANED payment on the internal org (admin worklist). */
  private async recordOrphan(ev: ProviderPaymentEvent): Promise<void> {
    const exists = await this.prisma.payment.findFirst({
      where: { provider: ev.provider, providerRef: ev.providerPaymentId },
    });
    if (exists) return;
    logger().event(
      'warn',
      'orphaned payment recorded',
      { provider: ev.provider, providerPaymentId: ev.providerPaymentId },
      'Payments',
    );
    const internal = await this.prisma.organization.findFirst({ where: { isInternal: true } });
    if (!internal) return;
    await this.prisma.payment
      .create({
        data: {
          organizationId: internal.id,
          provider: ev.provider,
          providerRef: ev.providerPaymentId,
          providerOrderId: ev.providerOrderId ?? null,
          amountMinor: ev.amountMinor ?? 0,
          currency: ev.currency ?? 'INR',
          status: 'ORPHANED',
          purpose: 'ORPHAN',
          idempotencyKey: `orphan_${ev.provider}_${ev.providerPaymentId}`,
          metadata: { event: ev.type },
        },
      })
      .catch(() => undefined);
  }

  /**
   * Cron: payments stuck PENDING with a provider order (browser closed before
   * the handler / webhook lost) — re-read the order and capture what was paid.
   * the earlier app lib/payment-orphan.ts only logged; here we recover.
   */
  async recoverOrphans(now = new Date()): Promise<Record<string, unknown>> {
    const out = { checked: 0, recovered: 0, expired: 0, orphaned: 0, skipped: false };
    const stale = await this.prisma.payment.findMany({
      where: {
        status: 'PENDING',
        providerOrderId: { not: null },
        createdAt: {
          lt: new Date(now.getTime() - 15 * 60_000),
          gt: new Date(now.getTime() - 7 * 86_400_000),
        },
      },
      take: 100,
    });
    for (const p of stale) {
      const provider = this.providers[p.provider];
      if (!provider?.isConfigured() || !provider.fetchOrderCaptures) continue;
      out.checked++;
      try {
        const caps = await provider.fetchOrderCaptures(p.providerOrderId!);
        const hit = caps.find((c) => c.amountMinor === p.amountMinor && c.currency === p.currency);
        if (hit) {
          await this.capture(
            p.id,
            { providerRef: hit.providerPaymentId, method: hit.method ?? p.provider.toLowerCase() },
            SYSTEM,
          );
          if (hit.providerSubscriptionId)
            await this.linkProviderSubscription(p.id, p.provider, hit.providerSubscriptionId);
          await this.audit.record({
            action: 'payment.recovered',
            entityType: 'Payment',
            entityId: p.id,
            actorType: 'SYSTEM',
            onBehalfOfOrgId: p.organizationId,
            after: { providerRef: hit.providerPaymentId },
          });
          out.recovered++;
        }
      } catch (e) {
        logger().event(
          'warn',
          'orphan recovery check failed',
          { paymentId: p.id, error: (e as Error).message },
          'Payments',
        );
      }
    }
    // Unpaid TEST/RAZORPAY payments older than 7 days are closed so cases can be paid again cleanly.
    const exp = await this.prisma.payment.updateMany({
      where: {
        status: { in: ['CREATED', 'PENDING'] },
        provider: { in: ['TEST', 'RAZORPAY', 'STRIPE'] },
        createdAt: { lt: new Date(now.getTime() - 7 * 86_400_000) },
      },
      data: { status: 'FAILED' },
    });
    out.expired = exp.count;
    out.orphaned = await this.prisma.payment.count({ where: { status: 'ORPHANED' } });
    return out;
  }

  // ── refunds ──────────────────────────────────────────────────────

  private refundDto(r: Refund): RefundDto {
    return {
      id: r.id,
      paymentId: r.paymentId,
      amountMinor: r.amountMinor,
      currency: r.currency,
      reason: r.reason,
      status: r.status,
      providerRefundId: r.providerRefundId,
      createdAt: r.createdAt.toISOString(),
    };
  }

  private async refundLimit(userId: string, currency: string): Promise<number | null> {
    const roles = await this.prisma.membership.findMany({
      where: { userId, status: 'ACTIVE', organization: { isInternal: true } },
      select: { role: { select: { limits: true } } },
    });
    const limits = roles
      .map((r) => refundLimitFor(r.role.limits as Record<string, number> | null, currency))
      .filter((x): x is number => typeof x === 'number');
    return limits.length ? Math.max(...limits) : null;
  }

  async refund(
    actorId: string,
    perms: Set<string>,
    paymentId: string,
    body: { amountMinor: number; reason: string; cancelCases: boolean },
  ): Promise<RefundDto> {
    const p = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { allocations: true },
    });
    if (!p) throw new AppError('NOT_FOUND', 'Payment not found');
    if (p.status !== 'CAPTURED')
      throw new AppError(
        'PRECONDITION_FAILED',
        `Only captured payments can be refunded (${p.status})`,
      );
    const provider = this.providers[p.provider];
    if (!provider?.refund)
      throw new AppError('SERVICE_UNAVAILABLE', `${p.provider} refunds are not supported`);
    const limit = perms.has('payment.settings')
      ? null
      : await this.refundLimit(actorId, p.currency);
    // Checked and reserved under a per-payment lock: two refunds at once must not both fit.
    const { row, refunded } = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${p.id}))`;
      const earlier = await tx.refund.findMany({
        where: { paymentId: p.id, status: { notIn: ['FAILED', 'REJECTED'] } },
        select: { amountMinor: true },
      });
      const refunded = earlier.reduce((sum, r) => sum + r.amountMinor, 0);
      if (body.amountMinor > p.amountMinor - refunded)
        throw new AppError('UNPROCESSABLE', 'Refund exceeds what is left on this payment', {
          refundableMinor: p.amountMinor - refunded,
        });
      // Role limit (C-22) for the whole payment, so it cannot be split into smaller refunds.
      // Above it, a super admin (payment.settings) must issue it.
      if (limit !== null && refunded + body.amountMinor > limit)
        throw new AppError('FORBIDDEN', 'This refund is above your limit — ask a super admin', {
          limitMinor: limit,
        });
      const row = await tx.refund.create({
        data: {
          paymentId: p.id,
          amountMinor: body.amountMinor,
          currency: p.currency,
          reason: body.reason,
          status: 'APPROVED',
          requestedById: actorId,
          approvedById: actorId,
        },
      });
      return { row, refunded };
    });
    let updated: Refund;
    try {
      if (!p.providerRef && (p.provider === 'RAZORPAY' || p.provider === 'STRIPE'))
        throw new Error('No provider payment id');
      const res = await provider.refund({
        providerPaymentId: p.providerRef ?? p.id,
        amountMinor: body.amountMinor,
        reason: body.reason,
        refundId: row.id,
      });
      updated = await this.prisma.refund.update({
        where: { id: row.id },
        data: {
          providerRefundId: res.providerRefundId,
          status: res.status === 'PROCESSED' ? 'PROCESSED' : 'APPROVED',
        },
      });
    } catch (e) {
      await this.prisma.refund.update({ where: { id: row.id }, data: { status: 'FAILED' } });
      throw new AppError(
        'SERVICE_UNAVAILABLE',
        `Refund failed at ${p.provider}: ${(e as Error).message.slice(0, 200)}`,
      );
    }
    if (refunded + body.amountMinor >= p.amountMinor)
      await this.prisma.payment.update({ where: { id: p.id }, data: { status: 'REFUNDED' } });
    await this.audit.record({
      action: 'payment.refunded',
      entityType: 'Payment',
      entityId: p.id,
      actorUserId: actorId,
      onBehalfOfOrgId: p.organizationId,
      after: { refundId: row.id, amountMinor: body.amountMinor, provider: p.provider },
      reason: body.reason,
    });
    if (body.cancelCases)
      for (const a of p.allocations)
        if (a.caseId)
          await this.workflow
            .transition(
              a.caseId,
              'CANCELLED',
              { userId: actorId, permissions: perms },
              { reasonCode: 'REFUNDED', note: body.reason },
            )
            .catch((e: unknown) =>
              logger().event(
                'warn',
                'refunded case not cancelled',
                { caseId: a.caseId, error: (e as Error).message },
                'Payments',
              ),
            );
    for (const h of this.refundHooks) {
      try {
        await h.fn(updated, p);
      } catch (e) {
        logger().event(
          'error',
          'refund hook failed',
          { hook: h.name, error: (e as Error).message },
          'Payments',
        );
      }
    }
    return this.refundDto(updated);
  }

  // ── admin views ──────────────────────────────────────────────────

  private async adminDto(
    p: Payment & {
      allocations: { caseId: string | null; case: { reference: string } | null }[];
      organization: { displayName: string };
      refunds: Refund[];
    },
  ): Promise<AdminPaymentDto> {
    return {
      ...this.dto(p),
      organizationId: p.organizationId,
      organizationName: p.organization.displayName,
      providerRef: p.providerRef,
      providerOrderId: p.providerOrderId,
      purpose: p.purpose,
      method: p.method,
      proofUrl: p.proofStorageKey
        ? await this.storage
            .presignGet({ key: p.proofStorageKey, expiresInSeconds: 600 })
            .catch(() => null)
        : null,
      rejectedReason: p.rejectedReason,
      verifiedById: p.verifiedById,
      verifiedAt: p.verifiedAt?.toISOString() ?? null,
      refundedMinor: p.refunds
        .filter((r) => !['FAILED', 'REJECTED'].includes(r.status))
        .reduce((s, r) => s + r.amountMinor, 0),
      caseReferences: p.allocations
        .map((a) => a.case?.reference)
        .filter((x): x is string => Boolean(x)),
    };
  }

  private readonly adminInclude = {
    allocations: { select: { caseId: true, case: { select: { reference: true } } } },
    organization: { select: { displayName: true } },
    refunds: true,
  } satisfies Prisma.PaymentInclude;

  async adminGet(id: string): Promise<AdminPaymentDto> {
    const p = await this.prisma.payment.findUnique({ where: { id }, include: this.adminInclude });
    if (!p) throw new AppError('NOT_FOUND', 'Payment not found');
    return this.adminDto(p);
  }

  async adminList(q: {
    status?: string;
    provider?: string;
    organizationId?: string;
    q?: string;
    cursor?: string;
    limit: number;
  }): Promise<Paginated<AdminPaymentDto>> {
    const where: Prisma.PaymentWhereInput = {
      ...(q.status ? { status: { in: q.status.split(',') } } : {}),
      ...(q.provider ? { provider: q.provider } : {}),
      ...(q.organizationId ? { organizationId: q.organizationId } : {}),
      ...(q.q
        ? {
            OR: [
              { providerRef: { contains: q.q, mode: 'insensitive' } },
              { id: q.q },
              {
                allocations: {
                  some: { case: { reference: { contains: q.q, mode: 'insensitive' } } },
                },
              },
            ],
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.payment.findMany({
        where,
        include: this.adminInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: q.limit + 1,
        ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}),
      }),
      this.prisma.payment.count({ where }),
    ]);
    const page = rows.slice(0, q.limit);
    return {
      items: await Promise.all(page.map((p) => this.adminDto(p))),
      nextCursor: rows.length > q.limit ? page[page.length - 1]!.id : null,
      total,
    };
  }
}
