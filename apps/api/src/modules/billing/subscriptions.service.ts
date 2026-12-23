/**
 * Plans + subscriptions (FR-122..FR-129). A subscription is PENDING until its
 * first payment is captured, then ACTIVE with the period's credits granted.
 * Plan changes follow subscriptions.proration (upgrade now prorated / now
 * full / at renewal; downgrade at renewal / now; cancel at period end / now).
 * Renewals: Razorpay subscriptions renew via `subscription.charged`
 * webhooks; the Test provider renews in the hourly cron (local test mode);
 * bank-transfer subscribers get a renewal payment to settle and fall to
 * PAST_DUE after a grace period.
 */
import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { type Plan, type Prisma, type Subscription } from '@prisma/client';
import { type z } from 'zod';
import {
  type ChangePlanResult,
  type CreditsSummary,
  type PaymentDto,
  type PaymentProviderCode,
  type PlanDto,
  type PublicPlanDto,
  type SubscriptionDto,
  type UpsertPlanRequestSchema,
  monthlyCreditsCenti,
  planPeriodMonths,
  readTranslations,
  translatePerks,
  translateText,
} from '@dd/shared';
import { AppError } from '../../common/app-error';
import { carryTranslations, translationsInput } from '../../common/i18n/translations-json';
import { contentLocale, currentContext } from '../../common/request-context';
import { logger } from '../../common/logger';
import { PRISMA, type Db } from '../../db/prisma.module';
import { AuditService } from '../audit/audit.service';
import { WorkflowService } from '../cases/workflow.service';
import { SettingsService } from '../config-centre/settings.service';
import { CronService } from '../internal/cron.service';
import { NotificationsService } from '../notifications/notifications.service';
import { type CapturedPayment, PaymentsService } from '../payments/payments.service';
import { CreditsService } from './credits.service';
import { AnalyticsService } from '../analytics/analytics.service';

type Tx = Prisma.TransactionClient;
type SubWithPlan = Subscription & { plan: Plan };
const GRACE_DAYS = 7;

/** End of `n` billing periods from `d` (MONTH = 1, HALF_YEAR = 6, YEAR = 12 months). */
export function addPeriod(d: Date, period: string, n = 1): Date {
  const x = new Date(d);
  if (period === 'YEAR') x.setUTCFullYear(x.getUTCFullYear() + n);
  else x.setUTCMonth(x.getUTCMonth() + n * planPeriodMonths(period));
  return x;
}

/**
 * Razorpay subscription total_count: how many charges to authorise up front
 * (about 5 years of renewals, whatever the period length).
 */
export function razorpayTotalCount(period: string): number {
  return Math.max(1, Math.round(60 / planPeriodMonths(period)));
}

export function priceIn(
  plan: Pick<Plan, 'currency' | 'priceMinor' | 'prices'>,
  currency: string,
): number | null {
  const prices = (plan.prices ?? {}) as Record<string, number>;
  if (typeof prices[currency] === 'number') return prices[currency]!;
  return plan.currency === currency ? plan.priceMinor : null;
}

export interface AutoProviderPlan {
  id: string;
  amountMinor: number;
  period: string;
}

/** An auto-created provider plan is reused only while price and period are unchanged. */
export function reusableProviderPlan(
  auto: AutoProviderPlan | undefined,
  amountMinor: number,
  period: string,
): string | null {
  return auto && auto.amountMinor === amountMinor && auto.period === period ? auto.id : null;
}

/** Prorated credit grant in centi-credits: floored to whole credits unless fractional grants are allowed. */
export function prorateCredits(diffCenti: number, frac: number, allowFractional: boolean): number {
  const raw = Math.max(0, diffCenti * frac);
  return allowFractional ? Math.round(raw) : Math.floor(raw / 100) * 100;
}

/** Fraction of the period still ahead, in [0,1]. */
export function remainingFraction(start: Date, end: Date, now: Date): number {
  const total = end.getTime() - start.getTime();
  if (total <= 0) return 0;
  return Math.min(1, Math.max(0, (end.getTime() - now.getTime()) / total));
}

@Injectable()
export class SubscriptionsService implements OnModuleInit {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    private readonly credits: CreditsService,
    private readonly payments: PaymentsService,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly workflow: WorkflowService,
    private readonly cron: CronService,
    private readonly analytics: AnalyticsService,
  ) {}

  onModuleInit(): void {
    this.payments.onCaptured('subscriptions', (p) => this.onCaptured(p));
    this.payments.onProviderSubscriptionEvent(async (ev) => {
      if (!ev.providerSubscriptionId) return;
      const sub = await this.prisma.subscription.findFirst({
        where: { providerRef: ev.providerSubscriptionId },
      });
      if (!sub) return;
      if (ev.type === 'subscription.cancelled' || ev.type === 'subscription.completed')
        await this.prisma.subscription.update({
          where: { id: sub.id },
          data: { status: 'CANCELLED', cancelledAt: new Date() },
        });
      if (ev.type === 'subscription.halted' || ev.type === 'subscription.pending')
        await this.prisma.subscription.update({
          where: { id: sub.id },
          data: { status: 'PAST_DUE' },
        });
    });
    // Credits go back when a case that consumed them is cancelled (credits.policy.refundOnCancel).
    this.workflow.onStatus('credits.refund-on-cancel', async (c) => {
      if (c.status !== 'CANCELLED') return;
      const policy = await this.settings.get('credits.policy', { ORGANIZATION: c.organizationId });
      if (policy.refundOnCancel) await this.credits.refundForCase(c.id, null, 'Case cancelled');
    });
    this.cron.register('subscriptions.renew', async () => this.renewDue());
    this.cron.register('credits.expire', async () => ({ expired: await this.credits.expireDue() }));
  }

  // ── plans ─────────────────────────────────────────────────────────

  /** Name + perks in the caller's language; admin endpoints get English + the raw translations. */
  planDto(p: Plan): PlanDto {
    const prices = { ...((p.prices ?? {}) as Record<string, number>) };
    prices[p.currency] ??= p.priceMinor;
    const locale = contentLocale();
    const admin = currentContext()?.path?.startsWith('/v1/admin') ?? false;
    return {
      id: p.id,
      code: p.code,
      version: p.version,
      name: translateText(p.translations, locale, 'name', p.name),
      period: p.period as PlanDto['period'],
      currency: p.currency,
      priceMinor: p.priceMinor,
      prices,
      includedCreditsCenti: p.includedCreditsCenti,
      overageUnitMinor: p.overageUnitMinor,
      perCaseDiscountBps: p.perCaseDiscountBps,
      rolloverPeriods: p.rolloverPeriods,
      rolloverMaxCenti: p.rolloverMaxCenti,
      defaultTierCode: p.defaultTierCode,
      includedTierCodes: p.includedTierCodes,
      includedRushUpgrades: p.includedRushUpgrades,
      eligibleCaseTypeCodes: p.eligibleCaseTypeCodes,
      perks: translatePerks(p.translations, locale, p.perks),
      visibility: p.visibility as PlanDto['visibility'],
      organizationId: p.organizationId,
      active: p.active,
      sortOrder: p.sortOrder,
      ...(admin ? { translations: readTranslations(p.translations) } : {}),
    };
  }

  /** Latest version per code. */
  private latest(rows: Plan[]): Plan[] {
    const by = new Map<string, Plan>();
    for (const p of rows) if ((by.get(p.code)?.version ?? 0) < p.version) by.set(p.code, p);
    return [...by.values()].sort(
      (a, b) => a.sortOrder - b.sortOrder || a.priceMinor - b.priceMinor,
    );
  }

  async listPlans(orgId: string | null, includeInactive = false): Promise<PlanDto[]> {
    const rows = await this.prisma.plan.findMany({
      where: includeInactive
        ? {}
        : {
            active: true,
            OR: [{ visibility: 'PUBLIC' }, ...(orgId ? [{ organizationId: orgId }] : [])],
          },
    });
    return this.latest(rows).map((p) => this.planDto(p));
  }

  /**
   * Marketing view for the unauthenticated landing page: PUBLIC + active plans
   * only (latest version), safe fields, priced in `currency` when the plan
   * offers it (else its primary currency).
   */
  async publicPlans(currency?: string): Promise<PublicPlanDto[]> {
    const rows = await this.prisma.plan.findMany({
      where: { active: true, visibility: 'PUBLIC', organizationId: null },
    });
    return this.latest(rows).map((p) => {
      const d = this.planDto(p);
      const inCurrency = currency !== undefined && d.prices[currency] !== undefined;
      return {
        code: d.code,
        name: d.name,
        period: d.period,
        currency: inCurrency ? currency : d.currency,
        priceMinor: inCurrency ? d.prices[currency]! : d.priceMinor,
        prices: d.prices,
        includedCreditsCenti: d.includedCreditsCenti,
        monthlyCreditsCenti: monthlyCreditsCenti(d.period, d.includedCreditsCenti),
        includedTierCodes: d.includedTierCodes,
        highlights: d.perks,
        sortOrder: d.sortOrder,
      };
    });
  }

  private async planByCode(code: string, orgId: string): Promise<Plan> {
    const rows = await this.prisma.plan.findMany({ where: { code, active: true } });
    const p = this.latest(rows)[0];
    if (!p || (p.visibility === 'PRIVATE' && p.organizationId !== orgId))
      throw new AppError('NOT_FOUND', 'Plan not found');
    return p;
  }

  /**
   * Admin upsert. Plans are versioned: if subscriptions reference the current
   * version, changes create version+1 (existing subscribers keep their terms).
   */
  async upsertPlan(
    actorId: string,
    code: string | null,
    body: z.output<typeof UpsertPlanRequestSchema>,
  ): Promise<PlanDto> {
    const planCode = code ?? body.code;
    if (!planCode)
      throw new AppError('VALIDATION_FAILED', 'code is required', [
        { path: 'code', message: 'Required' },
      ]);
    const data = {
      name: body.name,
      period: body.period,
      currency: body.currency,
      priceMinor: body.priceMinor,
      prices: { ...body.prices, [body.currency]: body.priceMinor },
      includedCreditsCenti: body.includedCreditsCenti,
      overageUnitMinor: body.overageUnitMinor,
      perCaseDiscountBps: body.perCaseDiscountBps,
      rolloverPeriods: body.rolloverPeriods,
      rolloverMaxCenti: body.rolloverMaxCenti,
      defaultTierCode: body.defaultTierCode,
      includedTierCodes: body.includedTierCodes,
      includedRushUpgrades: body.includedRushUpgrades,
      eligibleCaseTypeCodes: body.eligibleCaseTypeCodes,
      perks: body.perks,
      visibility: body.visibility,
      organizationId: body.organizationId,
      active: body.active,
      sortOrder: body.sortOrder,
    } satisfies Prisma.PlanUncheckedUpdateInput;
    const current = this.latest(await this.prisma.plan.findMany({ where: { code: planCode } }))[0];
    if (!code && current)
      throw new AppError('CONFLICT', `A plan with the code ${planCode} already exists`);
    const translations = translationsInput(body.translations);
    let row: Plan;
    if (!current) {
      row = await this.prisma.plan.create({
        data: { code: planCode, version: 1, ...data, translations },
      });
    } else if ((await this.prisma.subscription.count({ where: { planId: current.id } })) > 0) {
      await this.prisma.plan.update({ where: { id: current.id }, data: { active: false } });
      row = await this.prisma.plan.create({
        data: {
          code: planCode,
          version: current.version + 1,
          ...data,
          translations:
            body.translations === undefined
              ? carryTranslations(current.translations)
              : translations,
        },
      });
    } else {
      row = await this.prisma.plan.update({
        where: { id: current.id },
        data: { ...data, translations },
      });
    }
    await this.audit.record({
      action: current ? 'plan.updated' : 'plan.created',
      entityType: 'Plan',
      entityId: row.id,
      actorUserId: actorId,
      before: current ? this.planDto(current) : null,
      after: this.planDto(row),
      reason: body.reason ?? null,
    });
    return this.planDto(row);
  }

  // ── subscriptions ─────────────────────────────────────────────────

  private async dto(sub: SubWithPlan): Promise<SubscriptionDto> {
    const open = await this.prisma.payment.findFirst({
      where: { subscriptionId: sub.id, status: { in: ['CREATED', 'PENDING', 'VERIFYING'] } },
      orderBy: { createdAt: 'desc' },
      include: { allocations: { select: { caseId: true } } },
    });
    const pending = sub.pendingPlanId
      ? await this.prisma.plan.findUnique({ where: { id: sub.pendingPlanId } })
      : null;
    return {
      id: sub.id,
      organizationId: sub.organizationId,
      plan: this.planDto(sub.plan),
      status: sub.status,
      currency: this.subCurrency(sub),
      priceMinor: priceIn(sub.plan, this.subCurrency(sub)) ?? sub.plan.priceMinor,
      currentPeriodStart: sub.currentPeriodStart.toISOString(),
      currentPeriodEnd: sub.currentPeriodEnd.toISOString(),
      cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
      pendingPlanCode: pending?.code ?? null,
      provider: sub.provider,
      pendingPayment: open ? this.payments.dto(open) : null,
      creditsBalanceCenti: await this.credits.balance(sub.organizationId),
    };
  }

  private subCurrency(sub: SubWithPlan): string {
    return sub.currency ?? sub.plan.currency;
  }

  async current(orgId: string): Promise<SubscriptionDto | null> {
    const sub = await this.prisma.subscription.findFirst({
      where: {
        organizationId: orgId,
        status: { in: ['PENDING', 'TRIALING', 'ACTIVE', 'PAST_DUE'] },
      },
      include: { plan: true },
      orderBy: { createdAt: 'desc' },
    });
    return sub ? this.dto(sub) : null;
  }

  /**
   * Provider plan / price id for recurring billing. Admin-set ids
   * (Plan.providerPlanIds) win; otherwise one is created on the provider for
   * this price + period (Razorpay monthly x1/x6 or yearly; Stripe month x1/x6
   * or year) and remembered in Plan.meta.autoProviderPlans. Without keys, or if
   * creation fails, returns null and the first period is a one-off payment.
   */
  private async providerPlanId(
    plan: Plan,
    provider: PaymentProviderCode,
    currency: string,
  ): Promise<string | null> {
    const ids = (plan.providerPlanIds ?? {}) as Record<string, Record<string, string>>;
    if (ids[provider]?.[currency]) return ids[provider][currency];
    const amountMinor = priceIn(plan, currency);
    if (!amountMinor) return null;
    const meta = (plan.meta ?? {}) as Record<string, unknown> & {
      autoProviderPlans?: Record<string, AutoProviderPlan>;
    };
    const key = `${provider}:${currency}`;
    const known = reusableProviderPlan(meta.autoProviderPlans?.[key], amountMinor, plan.period);
    if (known) return known;
    let impl;
    try {
      impl = this.payments.provider(provider);
    } catch {
      return null;
    }
    if (!impl.createRecurringPlan) return null;
    try {
      const { providerPlanId } = await impl.createRecurringPlan({
        planCode: plan.code,
        name: plan.name,
        amountMinor,
        currency,
        period: plan.period,
      });
      const auto = {
        ...meta.autoProviderPlans,
        [key]: { id: providerPlanId, amountMinor, period: plan.period },
      };
      await this.prisma.plan.update({
        where: { id: plan.id },
        data: { meta: { ...meta, autoProviderPlans: auto } as Prisma.InputJsonValue },
      });
      return providerPlanId;
    } catch (e) {
      logger().event(
        'warn',
        'provider plan creation failed',
        { error: (e as Error).message, plan: plan.code, provider, currency },
        'Billing',
      );
      return null;
    }
  }

  async subscribe(
    userId: string,
    orgId: string,
    body: { planCode: string; currency?: string; provider?: PaymentProviderCode },
  ): Promise<SubscriptionDto> {
    const org = await this.prisma.organization.findUniqueOrThrow({ where: { id: orgId } });
    const plan = await this.planByCode(body.planCode, orgId);
    const currency = body.currency ?? org.billingCurrency;
    const price = priceIn(plan, currency);
    if (price === null)
      throw new AppError('UNPROCESSABLE', `${plan.name} is not sold in ${currency}`);
    const existing = await this.prisma.subscription.findFirst({
      where: { organizationId: orgId, status: { in: ['TRIALING', 'ACTIVE', 'PAST_DUE'] } },
    });
    if (existing)
      throw new AppError('CONFLICT', 'This organisation already has a plan — change it instead');
    // Abandon an earlier unpaid attempt.
    const stale = await this.prisma.subscription.findMany({
      where: { organizationId: orgId, status: 'PENDING' },
    });
    for (const s of stale) {
      await this.prisma.subscription.update({
        where: { id: s.id },
        data: { status: 'CANCELLED', cancelledAt: new Date() },
      });
      await this.prisma.payment.updateMany({
        where: { subscriptionId: s.id, status: { in: ['CREATED', 'PENDING'] } },
        data: { status: 'FAILED' },
      });
    }
    const now = new Date();
    const sub = await this.prisma.subscription.create({
      data: {
        organizationId: orgId,
        planId: plan.id,
        status: 'PENDING',
        currentPeriodStart: now,
        currentPeriodEnd: addPeriod(now, plan.period),
        currency,
      },
      include: { plan: true },
    });
    await this.audit.record({
      action: 'subscription.created',
      entityType: 'Subscription',
      entityId: sub.id,
      actorUserId: userId,
      onBehalfOfOrgId: orgId,
      after: { plan: plan.code, version: plan.version, currency, priceMinor: price },
    });
    if (price === 0) {
      await this.activate(sub.id, null);
    } else {
      const provider = body.provider ?? (await this.payments.defaultProvider(currency, orgId));
      const rzpPlan =
        provider === 'RAZORPAY' ? await this.providerPlanId(plan, 'RAZORPAY', currency) : null;
      // Phase 4: Stripe starts the subscription from Checkout when the plan has a Stripe price id;
      // without one the first period is a one-off payment and renewals are one-off too.
      const stripePrice =
        provider === 'STRIPE' ? await this.providerPlanId(plan, 'STRIPE', currency) : null;
      await this.payments.createRecord({
        organizationId: orgId,
        userId,
        provider,
        amountMinor: price,
        currency,
        purpose: 'SUBSCRIPTION',
        subscriptionId: sub.id,
        planCode: plan.code,
        notes: { plan: plan.code },
        extra: { kind: 'FIRST_PERIOD' },
        providerSubscription: rzpPlan
          ? { providerPlanId: rzpPlan, totalCount: razorpayTotalCount(plan.period) }
          : undefined,
        recurring: stripePrice ? { providerPlanId: stripePrice } : undefined,
        description: `${plan.name} plan`,
      });
      if (!rzpPlan)
        await this.prisma.subscription.update({ where: { id: sub.id }, data: { provider } });
    }
    return (await this.current(orgId))!;
  }

  /** First payment captured (or free plan): ACTIVE from now, credits granted. */
  private async activate(subscriptionId: string, paymentId: string | null): Promise<void> {
    const now = new Date();
    const sub = await this.prisma.$transaction(async (tx) => {
      const s = await tx.subscription.findUniqueOrThrow({
        where: { id: subscriptionId },
        include: { plan: true },
      });
      if (s.status !== 'PENDING') return null;
      await this.credits.lock(tx, s.organizationId);
      const updated = await tx.subscription.update({
        where: { id: s.id },
        data: {
          status: 'ACTIVE',
          currentPeriodStart: now,
          currentPeriodEnd: addPeriod(now, s.plan.period),
        },
        include: { plan: true },
      });
      await this.credits.grantPeriod(tx, updated, updated.plan);
      await this.audit.record(
        {
          action: 'subscription.activated',
          entityType: 'Subscription',
          entityId: s.id,
          actorType: 'SYSTEM',
          onBehalfOfOrgId: s.organizationId,
          after: { paymentId, credits: updated.plan.includedCreditsCenti },
        },
        tx,
      );
      return updated;
    });
    if (!sub) return;
    const cur = sub.currency ?? sub.plan.currency;
    const price = cur ? priceIn(sub.plan, cur) : null;
    await this.analytics.emit(
      'plan_subscribed',
      {
        plan: sub.plan.code,
        period: sub.plan.period,
        ...(price !== null && cur ? { value_minor: price, currency: cur } : {}),
      },
      { orgId: sub.organizationId, key: sub.id },
    );
    await this.notifyOrg(sub.organizationId, 'SUBSCRIPTION_ACTIVATED', {
      planName: sub.plan.name,
      credits: String(sub.plan.includedCreditsCenti / 100),
    });
  }

  private async notifyOrg(
    orgId: string,
    event: string,
    vars: Record<string, string>,
  ): Promise<void> {
    const members = await this.prisma.membership.findMany({
      where: {
        organizationId: orgId,
        status: 'ACTIVE',
        role: {
          permissions: {
            some: { permission: { code: { in: ['plan.subscribe', 'payment.pay'] } } },
          },
        },
      },
      select: { userId: true },
    });
    await this.notifications.notifyUsers(
      members.map((m) => m.userId),
      event,
      vars,
      { organizationId: orgId },
    );
  }

  private async onCaptured(p: CapturedPayment): Promise<void> {
    if (p.purpose !== 'SUBSCRIPTION' || !p.subscriptionId) return;
    const meta = (p.metadata ?? {}) as {
      kind?: string;
      change?: { planId: string; creditsCenti: number; full?: boolean };
      renewal?: boolean;
    };
    const sub = await this.prisma.subscription.findUnique({ where: { id: p.subscriptionId } });
    if (!sub) return;
    if (sub.status === 'PENDING') return this.activate(sub.id, p.id);
    if (meta.change) return this.applyChange(sub.id, meta.change, p.id);
    if (meta.renewal) return this.renew(sub.id, p.id);
  }

  private async applyChange(
    subscriptionId: string,
    change: { planId: string; creditsCenti: number; full?: boolean },
    paymentId: string | null,
  ): Promise<void> {
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const s = await tx.subscription.findUniqueOrThrow({
        where: { id: subscriptionId },
        include: { plan: true },
      });
      await this.credits.lock(tx, s.organizationId);
      const plan = await tx.plan.findUniqueOrThrow({ where: { id: change.planId } });
      const updated = await tx.subscription.update({
        where: { id: s.id },
        data: {
          planId: plan.id,
          pendingPlanId: null,
          ...(change.full
            ? { currentPeriodStart: now, currentPeriodEnd: addPeriod(now, plan.period) }
            : {}),
        },
        include: { plan: true },
      });
      await this.credits.grantPeriod(
        tx,
        updated,
        plan,
        change.creditsCenti,
        `:change:${paymentId ?? now.toISOString()}`,
      );
      await this.audit.record(
        {
          action: 'subscription.plan_changed',
          entityType: 'Subscription',
          entityId: s.id,
          actorType: 'SYSTEM',
          onBehalfOfOrgId: s.organizationId,
          before: { plan: s.plan.code },
          after: { plan: plan.code, creditsCenti: change.creditsCenti, paymentId },
        },
        tx,
      );
    });
  }

  async change(
    userId: string,
    orgId: string,
    isStaff: boolean,
    body: { planCode: string; when?: 'NOW' | 'PERIOD_END' },
  ): Promise<ChangePlanResult> {
    const sub = await this.prisma.subscription.findFirst({
      where: { organizationId: orgId, status: { in: ['ACTIVE', 'TRIALING', 'PAST_DUE'] } },
      include: { plan: true },
      orderBy: { createdAt: 'desc' },
    });
    if (!sub) throw new AppError('PRECONDITION_FAILED', 'No active plan to change');
    const currency = this.subCurrency(sub);
    const next = await this.planByCode(body.planCode, orgId);
    const oldPrice = priceIn(sub.plan, currency) ?? sub.plan.priceMinor;
    const newPrice = priceIn(next, currency);
    if (newPrice === null)
      throw new AppError('UNPROCESSABLE', `${next.name} is not sold in ${currency}`);
    const kind: ChangePlanResult['kind'] =
      next.id === sub.planId
        ? 'SAME'
        : newPrice > oldPrice ||
            (newPrice === oldPrice && next.includedCreditsCenti > sub.plan.includedCreditsCenti)
          ? 'UPGRADE'
          : 'DOWNGRADE';
    const rules = await this.settings.get('subscriptions.proration', { PLAN: next.code });
    const result = (effective: 'NOW' | 'PERIOD_END', credits: number, charge: number) =>
      this.current(orgId).then((s) => ({
        subscription: s!,
        kind,
        effective,
        creditsGrantedCenti: credits,
        chargeMinor: charge,
      }));
    if (kind === 'SAME') {
      if (sub.pendingPlanId || sub.cancelAtPeriodEnd)
        await this.prisma.subscription.update({
          where: { id: sub.id },
          data: { pendingPlanId: null, cancelAtPeriodEnd: false },
        });
      return result('NOW', 0, 0);
    }
    const override = isStaff ? body.when : undefined;
    const mode =
      kind === 'UPGRADE'
        ? override === 'PERIOD_END'
          ? 'NEXT_PERIOD'
          : override === 'NOW' && rules.upgrade === 'NEXT_PERIOD'
            ? 'IMMEDIATE_PRORATED'
            : rules.upgrade
        : override === 'NOW'
          ? 'IMMEDIATE'
          : override === 'PERIOD_END'
            ? 'NEXT_PERIOD'
            : rules.downgrade;
    // Switching between period lengths (1 / 6 / 12 months) can't be prorated
    // cleanly, so it takes effect at renewal (staff can still force NOW).
    const crossPeriod = next.period !== sub.plan.period && override !== 'NOW';
    const finalMode = crossPeriod ? 'NEXT_PERIOD' : mode;
    await this.audit.record({
      action: 'subscription.change_requested',
      entityType: 'Subscription',
      entityId: sub.id,
      actorUserId: userId,
      onBehalfOfOrgId: orgId,
      before: { plan: sub.plan.code },
      after: { plan: next.code, kind, mode: finalMode },
    });
    if (finalMode === 'NEXT_PERIOD') {
      await this.prisma.subscription.update({
        where: { id: sub.id },
        data: { pendingPlanId: next.id },
      });
      return result('PERIOD_END', 0, 0);
    }
    if (finalMode === 'IMMEDIATE') {
      // Downgrade now: switch plan; no refund of the price difference, no extra credits.
      await this.applyChange(sub.id, { planId: next.id, creditsCenti: 0 }, null);
      return result('NOW', 0, 0);
    }
    const full = finalMode === 'IMMEDIATE_FULL';
    const frac = full
      ? 1
      : remainingFraction(sub.currentPeriodStart, sub.currentPeriodEnd, new Date());
    const charge = full ? newPrice : Math.max(0, Math.round((newPrice - oldPrice) * frac));
    const allowFractional = await this.settings.get('credits.allowFractional', {
      PLAN: next.code,
      ORGANIZATION: orgId,
    });
    const credits = full
      ? next.includedCreditsCenti
      : prorateCredits(
          next.includedCreditsCenti - sub.plan.includedCreditsCenti,
          frac,
          allowFractional,
        );
    const change = { planId: next.id, creditsCenti: credits, full };
    if (charge === 0) {
      await this.applyChange(sub.id, change, null);
      return result('NOW', credits, 0);
    }
    await this.payments.createRecord({
      organizationId: orgId,
      userId,
      // Provider-managed subscriptions (Razorpay / Stripe) bill changes as one-off payments via the router.
      provider:
        (sub.provider as PaymentProviderCode | null) && !sub.providerRef
          ? (sub.provider as PaymentProviderCode)
          : await this.payments.defaultProvider(currency, orgId),
      amountMinor: charge,
      currency,
      purpose: 'SUBSCRIPTION',
      subscriptionId: sub.id,
      planCode: next.code,
      notes: { plan: next.code, change: kind },
      extra: { kind: 'CHANGE', change },
    });
    return result('NOW', credits, charge);
  }

  async cancel(
    userId: string,
    orgId: string,
    isStaff: boolean,
    body: { reason?: string; immediate?: boolean },
  ): Promise<SubscriptionDto> {
    const sub = await this.prisma.subscription.findFirst({
      where: {
        organizationId: orgId,
        status: { in: ['PENDING', 'ACTIVE', 'TRIALING', 'PAST_DUE'] },
      },
      include: { plan: true },
      orderBy: { createdAt: 'desc' },
    });
    if (!sub) throw new AppError('PRECONDITION_FAILED', 'No plan to cancel');
    const rules = await this.settings.get('subscriptions.proration', { PLAN: sub.plan.code });
    const immediate =
      sub.status === 'PENDING' ||
      (isStaff && body.immediate !== undefined ? body.immediate : rules.cancel === 'IMMEDIATE');
    if (sub.providerRef && sub.provider) {
      await this.payments
        .cancelProviderSubscription(
          sub.provider as PaymentProviderCode,
          sub.providerRef,
          !immediate,
        )
        .catch((e: unknown) =>
          logger().event(
            'warn',
            'provider subscription cancel failed',
            { error: (e as Error).message },
            'Billing',
          ),
        );
    }
    await this.prisma.subscription.update({
      where: { id: sub.id },
      data: immediate
        ? {
            status: 'CANCELLED',
            cancelledAt: new Date(),
            cancelAtPeriodEnd: false,
            pendingPlanId: null,
          }
        : { cancelAtPeriodEnd: true, pendingPlanId: null },
    });
    await this.prisma.payment.updateMany({
      where: { subscriptionId: sub.id, status: { in: ['CREATED', 'PENDING'] } },
      data: { status: 'FAILED' },
    });
    await this.audit.record({
      action: 'subscription.cancelled',
      entityType: 'Subscription',
      entityId: sub.id,
      actorUserId: userId,
      onBehalfOfOrgId: orgId,
      after: { immediate },
      reason: body.reason ?? null,
    });
    if (sub.status !== 'PENDING')
      await this.analytics.emit(
        'plan_cancelled',
        { plan: sub.plan.code, immediate },
        { userId, orgId, key: `${sub.id}:${immediate ? 'now' : 'period_end'}` },
      );
    if (sub.status !== 'PENDING')
      await this.notifyOrg(orgId, 'SUBSCRIPTION_CANCELLED', {
        planName: sub.plan.name,
        endsAt: (immediate ? new Date() : sub.currentPeriodEnd).toISOString().slice(0, 10),
      });
    const after = await this.prisma.subscription.findUniqueOrThrow({
      where: { id: sub.id },
      include: { plan: true },
    });
    return this.dto(after);
  }

  /** Roll a subscription into its next period: pending plan change, rollover cap, grant. */
  async renew(subscriptionId: string, paymentId: string | null): Promise<void> {
    await this.prisma.$transaction(async (tx: Tx) => {
      const s = await tx.subscription.findUniqueOrThrow({
        where: { id: subscriptionId },
        include: { plan: true },
      });
      if (s.status === 'CANCELLED') return;
      await this.credits.lock(tx, s.organizationId);
      const plan = s.pendingPlanId
        ? await tx.plan.findUniqueOrThrow({ where: { id: s.pendingPlanId } })
        : s.plan;
      const start = s.currentPeriodEnd;
      const updated = await tx.subscription.update({
        where: { id: s.id },
        data: {
          planId: plan.id,
          pendingPlanId: null,
          status: 'ACTIVE',
          graceUntil: null,
          currentPeriodStart: start,
          currentPeriodEnd: addPeriod(start, plan.period),
        },
        include: { plan: true },
      });
      await this.credits.applyRolloverCap(tx, s.organizationId, plan.rolloverMaxCenti, s.id, start);
      await this.credits.grantPeriod(tx, updated, plan);
      await this.audit.record(
        {
          action: 'subscription.renewed',
          entityType: 'Subscription',
          entityId: s.id,
          actorType: 'SYSTEM',
          onBehalfOfOrgId: s.organizationId,
          after: { plan: plan.code, periodStart: start, paymentId },
        },
        tx,
      );
    });
  }

  /** Hourly: end cancelled-at-period-end plans, renew test-mode plans, chase manual renewals. */
  async renewDue(now = new Date()): Promise<Record<string, number>> {
    const out = { ended: 0, renewed: 0, awaitingPayment: 0, pastDue: 0 };
    const due = await this.prisma.subscription.findMany({
      where: { status: { in: ['ACTIVE', 'TRIALING', 'PAST_DUE'] }, currentPeriodEnd: { lte: now } },
      include: { plan: true },
      take: 200,
    });
    for (const s of due) {
      if (s.cancelAtPeriodEnd) {
        await this.prisma.subscription.update({
          where: { id: s.id },
          data: { status: 'CANCELLED', cancelledAt: now },
        });
        out.ended++;
        continue;
      }
      const currency = this.subCurrency(s);
      const plan = s.pendingPlanId
        ? await this.prisma.plan.findUniqueOrThrow({ where: { id: s.pendingPlanId } })
        : s.plan;
      const price = priceIn(plan, currency) ?? plan.priceMinor;
      if (price === 0 || s.provider === 'TEST' || (!s.provider && !s.providerRef)) {
        // Test mode (local) / free plans renew automatically.
        if (s.provider === 'TEST' && price > 0) {
          const p = await this.prisma.payment
            .create({
              data: {
                organizationId: s.organizationId,
                provider: 'TEST',
                amountMinor: price,
                currency,
                status: 'PENDING',
                purpose: 'SUBSCRIPTION',
                subscriptionId: s.id,
                idempotencyKey: `renew_${s.id}_${s.currentPeriodEnd.toISOString()}`,
                metadata: { renewal: true },
              },
            })
            .catch(() => null);
          if (p)
            await this.payments.capture(
              p.id,
              { providerRef: `test_renew_${p.id.slice(-10)}`, method: 'test' },
              { userId: null, permissions: [], system: true },
            );
        } else {
          await this.renew(s.id, null);
        }
        out.renewed++;
        continue;
      }
      if (s.providerRef) {
        // Provider-managed (Razorpay): the subscription.charged webhook renews; mark overdue after grace.
        if (
          now.getTime() > s.currentPeriodEnd.getTime() + GRACE_DAYS * 86_400_000 &&
          s.status !== 'PAST_DUE'
        ) {
          await this.prisma.subscription.update({
            where: { id: s.id },
            data: { status: 'PAST_DUE' },
          });
          out.pastDue++;
        }
        continue;
      }
      // Manual (bank transfer): one renewal payment to settle; PAST_DUE after grace.
      const open = await this.prisma.payment.findFirst({
        where: { subscriptionId: s.id, status: { in: ['CREATED', 'PENDING', 'VERIFYING'] } },
      });
      if (!open) {
        await this.payments
          .createRecord({
            organizationId: s.organizationId,
            userId: null,
            provider: (s.provider as PaymentProviderCode) ?? 'BANK_TRANSFER',
            amountMinor: price,
            currency,
            purpose: 'SUBSCRIPTION',
            subscriptionId: s.id,
            planCode: plan.code,
            extra: { renewal: true },
          })
          .catch((e: unknown) =>
            logger().event(
              'warn',
              'renewal payment not created',
              { subscriptionId: s.id, error: (e as Error).message },
              'Billing',
            ),
          );
        out.awaitingPayment++;
      }
      if (
        now.getTime() > s.currentPeriodEnd.getTime() + GRACE_DAYS * 86_400_000 &&
        s.status !== 'PAST_DUE'
      ) {
        await this.prisma.subscription.update({
          where: { id: s.id },
          data: {
            status: 'PAST_DUE',
            graceUntil: new Date(s.currentPeriodEnd.getTime() + GRACE_DAYS * 86_400_000),
          },
        });
        out.pastDue++;
      }
    }
    return out;
  }

  // ── credits ───────────────────────────────────────────────────────

  async creditsSummary(
    orgId: string,
    q: { cursor?: string; limit: number },
  ): Promise<CreditsSummary> {
    const sub = await this.credits.activeSubscription(orgId);
    const lots = await this.credits.lots(orgId);
    const now = new Date();
    const live = lots.filter((l) => l.remaining > 0 && (!l.expiresAt || l.expiresAt > now));
    const nextExpiry = live
      .filter((l) => l.expiresAt)
      .sort((a, b) => a.expiresAt!.getTime() - b.expiresAt!.getTime())[0];
    const rows = await this.prisma.creditLedger.findMany({
      where: { organizationId: orgId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: q.limit + 1,
      ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}),
    });
    const page = rows.slice(0, q.limit);
    const caseIds = page.map((r) => r.caseId).filter((x): x is string => Boolean(x));
    const refs = new Map(
      (
        await this.prisma.case.findMany({
          where: { id: { in: caseIds } },
          select: { id: true, reference: true },
        })
      ).map((c) => [c.id, c.reference]),
    );
    const hasAny = lots.length > 0;
    return {
      organizationId: orgId,
      balanceCenti: sub || hasAny ? live.reduce((s, l) => s + l.remaining, 0) : null,
      nextExpiryAt: nextExpiry?.expiresAt?.toISOString() ?? null,
      expiringCenti: nextExpiry
        ? live
            .filter((l) => l.expiresAt?.getTime() === nextExpiry.expiresAt!.getTime())
            .reduce((s, l) => s + l.remaining, 0)
        : 0,
      planCode: sub?.plan.code ?? null,
      periodEnd: sub?.currentPeriodEnd.toISOString() ?? null,
      entries: page.map((r) => ({
        id: r.id,
        type: r.type,
        amountCenti: r.amountCenti,
        caseId: r.caseId,
        caseReference: r.caseId ? (refs.get(r.caseId) ?? null) : null,
        isBonus: r.isBonus,
        expiresAt: r.expiresAt?.toISOString() ?? null,
        reason: r.reason,
        createdAt: r.createdAt.toISOString(),
      })),
      nextCursor: rows.length > q.limit ? page[page.length - 1]!.id : null,
    };
  }

  /** Staff view of an organisation's subscriptions (history). */
  async adminList(orgId?: string): Promise<SubscriptionDto[]> {
    const subs = await this.prisma.subscription.findMany({
      where: orgId
        ? { organizationId: orgId }
        : { status: { in: ['PENDING', 'ACTIVE', 'TRIALING', 'PAST_DUE'] } },
      include: { plan: true },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return Promise.all(subs.map(async (s) => this.dto(s)));
  }

  /** For tests/admin tools: pending payment of a subscription. */
  async pendingPayment(subscriptionId: string): Promise<PaymentDto | null> {
    const p = await this.prisma.payment.findFirst({
      where: { subscriptionId, status: { in: ['CREATED', 'PENDING'] } },
      include: { allocations: { select: { caseId: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return p ? this.payments.dto(p) : null;
  }
}
