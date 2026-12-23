/**
 * Credit ledger (FR-125..FR-129). Append-only CreditLedger rows; every
 * movement has an idempotency key so retries can never grant or debit twice.
 *
 * Balance model (FIFO lots): positive rows (GRANT / ROLLOVER / REFUND /
 * +ADJUSTMENT) are lots with an optional expiry; negative rows (DEBIT /
 * EXPIRY / -ADJUSTMENT) consume the lots that expire first. Usable balance =
 * remaining in unexpired lots. The hourly cron writes EXPIRY rows for lots
 * that expired with credits left (so the ledger sum stays the truth).
 *
 * Entitlement: a case is covered when the org has an ACTIVE/TRIALING plan
 * that includes the case type (and tier, when the plan limits tiers); the
 * debit happens when the design is approved. Shortfall is charged per case
 * (overage) at the case price minus the plan's per-case discount.
 */
import { Inject, Injectable } from '@nestjs/common';
import { type CreditLedger, type LedgerEntryType, type Prisma } from '@prisma/client';
import {
  coverFromBalance,
  divRoundHalfUp,
  planPeriodMonths,
  PriceSnapshotSchema,
} from '@dd/shared';
import { AppError } from '../../common/app-error';
import { PRISMA, type Db } from '../../db/prisma.module';
import { AuditService } from '../audit/audit.service';
import { SettingsService } from '../config-centre/settings.service';

type Tx = Prisma.TransactionClient;

export interface Lot {
  id: string;
  remaining: number;
  expiresAt: Date | null;
  createdAt: Date;
}

export interface Coverage {
  status: 'COVERED' | 'PARTIAL' | 'PAY' | 'NO_PLAN';
  coveredByCredits: boolean;
  debitCenti: number;
  shortfallCenti: number;
  payMinor: number;
  reason: string | null;
  subscriptionId: string | null;
  /** Membership discount applied to payMinor (null when none). */
  memberDiscount?: MemberDiscount | null;
}

export interface MemberDiscount {
  planCode: string;
  planName: string;
  bps: number;
  /** Amount taken off, minor units (payMinor is already net of it). */
  amountMinor: number;
}

/**
 * Member price for a pay-per-case amount: `bps` off, rounded half-up.
 * Pure: exported for unit tests.
 */
export function applyMemberDiscount(
  grossMinor: number,
  plan: { code: string; name: string; perCaseDiscountBps: number | null } | null | undefined,
): { payMinor: number; discount: MemberDiscount | null } {
  const bps = Math.min(10_000, Math.max(0, plan?.perCaseDiscountBps ?? 0));
  if (!plan || bps === 0 || grossMinor <= 0) return { payMinor: grossMinor, discount: null };
  const amountMinor = divRoundHalfUp(grossMinor * bps, 10_000);
  return {
    payMinor: grossMinor - amountMinor,
    discount: { planCode: plan.code, planName: plan.name, bps, amountMinor },
  };
}

const POSITIVE: LedgerEntryType[] = ['GRANT', 'ROLLOVER', 'REFUND', 'ADJUSTMENT'];

/** Replay the ledger FIFO-by-expiry. Pure: exported for unit tests. */
export function replayLots(
  rows: Pick<
    CreditLedger,
    'id' | 'type' | 'amountCenti' | 'expiresAt' | 'createdAt' | 'idempotencyKey'
  >[],
): Lot[] {
  const lots: Lot[] = [];
  const sorted = [...rows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  for (const r of sorted) {
    if (r.amountCenti > 0 && POSITIVE.includes(r.type)) {
      lots.push({
        id: r.id,
        remaining: r.amountCenti,
        expiresAt: r.expiresAt,
        createdAt: r.createdAt,
      });
      continue;
    }
    if (r.amountCenti >= 0) continue;
    let need = -r.amountCenti;
    // EXPIRY rows target their own lot (idempotencyKey expiry:<lotId>).
    const target = r.type === 'EXPIRY' ? r.idempotencyKey?.match(/^expiry:(.+)$/)?.[1] : undefined;
    if (target) {
      const lot = lots.find((l) => l.id === target);
      if (lot) {
        const take = Math.min(lot.remaining, need);
        lot.remaining -= take;
        need -= take;
      }
    }
    const usable = lots
      .filter((l) => l.remaining > 0 && (!l.expiresAt || l.expiresAt > r.createdAt))
      .sort(
        (a, b) =>
          (a.expiresAt?.getTime() ?? Number.MAX_SAFE_INTEGER) -
            (b.expiresAt?.getTime() ?? Number.MAX_SAFE_INTEGER) ||
          a.createdAt.getTime() - b.createdAt.getTime(),
      );
    for (const lot of usable) {
      if (need <= 0) break;
      const take = Math.min(lot.remaining, need);
      lot.remaining -= take;
      need -= take;
    }
    // Over-consumption (should not happen: debits are checked) becomes a negative lot.
    if (need > 0)
      lots.push({ id: `${r.id}:debt`, remaining: -need, expiresAt: null, createdAt: r.createdAt });
  }
  return lots;
}

export function balanceFromLots(lots: Lot[], at: Date): number {
  return lots
    .filter((l) => !l.expiresAt || l.expiresAt > at || l.remaining < 0)
    .reduce((s, l) => s + l.remaining, 0);
}

@Injectable()
export class CreditsService {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
  ) {}

  /** Serialise ledger writes per organisation (transaction-scoped advisory lock). */
  async lock(tx: Tx, organizationId: string): Promise<void> {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`credits:${organizationId}`}))`;
  }

  async lots(organizationId: string, db: Tx | Db = this.prisma): Promise<Lot[]> {
    const rows = await db.creditLedger.findMany({
      where: { organizationId },
      select: {
        id: true,
        type: true,
        amountCenti: true,
        expiresAt: true,
        createdAt: true,
        idempotencyKey: true,
      },
    });
    return replayLots(rows);
  }

  async balance(
    organizationId: string,
    db: Tx | Db = this.prisma,
    at = new Date(),
  ): Promise<number> {
    return balanceFromLots(await this.lots(organizationId, db), at);
  }

  async activeSubscription(organizationId: string, db: Tx | Db = this.prisma) {
    return db.subscription.findFirst({
      where: { organizationId, status: { in: ['ACTIVE', 'TRIALING'] } },
      include: { plan: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Balance when the org has an active plan, else null. */
  async balanceIfPlan(organizationId: string): Promise<number | null> {
    const sub = await this.activeSubscription(organizationId);
    if (!sub) {
      // Credits granted without a plan (bonus / adjustment) still count.
      const any = await this.prisma.creditLedger.count({ where: { organizationId } });
      return any ? this.balance(organizationId) : null;
    }
    return this.balance(organizationId);
  }

  /** Entitlement check used by quotes and at approval. */
  async coverage(
    input: {
      organizationId: string;
      caseTypeCode: string;
      tierCode: string;
      creditsRequiredCenti: number;
      totalMinor: number;
    },
    db: Tx | Db = this.prisma,
  ): Promise<Coverage> {
    const sub = await this.activeSubscription(input.organizationId, db);
    const plan = sub?.plan;
    const pay = (
      reason: string | null,
      status: Coverage['status'],
      subId: string | null,
      discounted = false,
    ): Coverage => {
      const d = applyMemberDiscount(input.totalMinor, discounted ? plan : null);
      return {
        status,
        coveredByCredits: false,
        debitCenti: 0,
        shortfallCenti: input.creditsRequiredCenti,
        payMinor: d.payMinor,
        reason,
        subscriptionId: subId,
        memberDiscount: d.discount,
      };
    };
    if (!sub) {
      const bal = await this.balance(input.organizationId, db);
      if (bal <= 0) return pay('No active plan', 'NO_PLAN', null);
    }
    if (plan) {
      if (
        plan.eligibleCaseTypeCodes.length &&
        !plan.eligibleCaseTypeCodes.includes(input.caseTypeCode)
      )
        return pay(`${input.caseTypeCode} is not included in ${plan.name}`, 'PAY', sub!.id, true);
      if (plan.includedTierCodes.length && !plan.includedTierCodes.includes(input.tierCode))
        return pay(
          `${input.tierCode} turnaround is not included in ${plan.name}`,
          'PAY',
          sub!.id,
          true,
        );
    }
    const policy = await this.settings.get('credits.policy', {
      ORGANIZATION: input.organizationId,
      PLAN: plan?.code,
    });
    const balance = await this.balance(input.organizationId, db);
    const { debitCenti, shortfallCenti } = coverFromBalance(balance, input.creditsRequiredCenti);
    // Pure discount membership (no credits in the plan, none on the balance): member price.
    if (plan && plan.includedCreditsCenti === 0 && debitCenti === 0)
      return pay(`${plan.name} member price`, 'PAY', sub!.id, true);
    if (input.creditsRequiredCenti === 0 || shortfallCenti === 0)
      return {
        status: 'COVERED',
        coveredByCredits: true,
        debitCenti: input.creditsRequiredCenti,
        shortfallCenti: 0,
        payMinor: 0,
        reason: null,
        subscriptionId: sub?.id ?? null,
      };
    if (debitCenti === 0 || !policy.allowPartial)
      return pay('Not enough credits — pay per case', 'PAY', sub?.id ?? null, true);
    const share = Math.ceil((input.totalMinor * shortfallCenti) / input.creditsRequiredCenti);
    const d = applyMemberDiscount(share, plan);
    return {
      status: 'PARTIAL',
      coveredByCredits: false,
      debitCenti,
      shortfallCenti,
      payMinor: d.payMinor,
      reason: 'Credits cover part of this case; the rest is charged per case',
      subscriptionId: sub?.id ?? null,
      memberDiscount: d.discount,
    };
  }

  /** Write one ledger row; same idempotencyKey -> returns the existing row. */
  async entry(
    tx: Tx,
    data: {
      organizationId: string;
      type: LedgerEntryType;
      amountCenti: number;
      idempotencyKey: string;
      caseId?: string | null;
      subscriptionId?: string | null;
      expiresAt?: Date | null;
      isBonus?: boolean;
      reason?: string | null;
      createdById?: string | null;
    },
  ): Promise<{ row: CreditLedger; created: boolean }> {
    const existing = await tx.creditLedger.findUnique({
      where: { idempotencyKey: data.idempotencyKey },
    });
    if (existing) return { row: existing, created: false };
    const row = await tx.creditLedger.create({
      data: {
        organizationId: data.organizationId,
        type: data.type,
        amountCenti: data.amountCenti,
        idempotencyKey: data.idempotencyKey,
        caseId: data.caseId ?? null,
        subscriptionId: data.subscriptionId ?? null,
        expiresAt: data.expiresAt ?? null,
        isBonus: data.isBonus ?? false,
        reason: data.reason ?? null,
        createdById: data.createdById ?? null,
      },
    });
    return { row, created: true };
  }

  /**
   * At approval: debit credits for the case and set what is left to pay.
   * Runs inside the approve transaction. Idempotent per case.
   */
  async consumeForCase(
    tx: Tx,
    c: {
      id: string;
      reference: string;
      organizationId: string;
      amountMinor: number | null;
      creditsCenti: number | null;
      caseTypeCode: string;
      tierCode: string;
    },
    actorUserId: string | null,
  ): Promise<Coverage> {
    await this.lock(tx, c.organizationId);
    const prior = await tx.creditLedger.findUnique({
      where: { idempotencyKey: `case:${c.id}:debit` },
    });
    // Gross from the immutable price snapshot, so a re-run can never discount twice.
    const snap = await tx.case.findUnique({ where: { id: c.id }, select: { priceSnapshot: true } });
    const parsed = PriceSnapshotSchema.safeParse(snap?.priceSnapshot);
    const grossMinor = parsed.success ? parsed.data.totalMinor : (c.amountMinor ?? 0);
    const cov = await this.coverage(
      {
        organizationId: c.organizationId,
        caseTypeCode: c.caseTypeCode,
        tierCode: c.tierCode,
        creditsRequiredCenti: c.creditsCenti ?? 0,
        totalMinor: grossMinor,
      },
      tx,
    );
    if (prior) return { ...cov, debitCenti: -prior.amountCenti };
    if (cov.status === 'NO_PLAN') return cov;
    if (cov.debitCenti > 0) {
      await this.entry(tx, {
        organizationId: c.organizationId,
        type: 'DEBIT',
        amountCenti: -cov.debitCenti,
        idempotencyKey: `case:${c.id}:debit`,
        caseId: c.id,
        subscriptionId: cov.subscriptionId,
        reason: `Case ${c.reference} approved`,
        createdById: actorUserId,
      });
    }
    if (cov.payMinor !== (c.amountMinor ?? 0))
      await tx.case.update({ where: { id: c.id }, data: { amountMinor: cov.payMinor } });
    await this.audit.record(
      {
        action: 'credits.consumed',
        entityType: 'Case',
        entityId: c.id,
        actorUserId,
        onBehalfOfOrgId: c.organizationId,
        after: {
          status: cov.status,
          debitCenti: cov.debitCenti,
          payMinor: cov.payMinor,
          originalAmountMinor: c.amountMinor,
          memberDiscount: cov.memberDiscount ?? null,
        },
      },
      tx,
    );
    return cov;
  }

  /** On cancel: give back what the case debited (once). */
  async refundForCase(caseId: string, actorUserId: string | null, reason: string): Promise<number> {
    return this.prisma.$transaction(async (tx) => {
      const debit = await tx.creditLedger.findUnique({
        where: { idempotencyKey: `case:${caseId}:debit` },
      });
      if (!debit || debit.amountCenti >= 0) return 0;
      await this.lock(tx, debit.organizationId);
      const sub = await this.activeSubscription(debit.organizationId, tx);
      const { created } = await this.entry(tx, {
        organizationId: debit.organizationId,
        type: 'REFUND',
        amountCenti: -debit.amountCenti,
        idempotencyKey: `case:${caseId}:refund`,
        caseId,
        subscriptionId: debit.subscriptionId,
        expiresAt: sub ? this.lotExpiry(sub.currentPeriodEnd, sub.plan) : null,
        reason,
        createdById: actorUserId,
      });
      if (!created) return 0;
      await this.audit.record(
        {
          action: 'credits.refunded',
          entityType: 'Case',
          entityId: caseId,
          actorUserId,
          onBehalfOfOrgId: debit.organizationId,
          after: { amountCenti: -debit.amountCenti },
          reason,
        },
        tx,
      );
      return -debit.amountCenti;
    });
  }

  /** Expiry for a lot granted in a period ending at periodEnd (rollover rule). */
  lotExpiry(periodEnd: Date, plan: { period: string; rolloverPeriods: number }): Date {
    const d = new Date(periodEnd);
    if (plan.period === 'YEAR') d.setUTCFullYear(d.getUTCFullYear() + plan.rolloverPeriods);
    else d.setUTCMonth(d.getUTCMonth() + plan.rolloverPeriods * planPeriodMonths(plan.period));
    return d;
  }

  /** Grant a period's credits (idempotent per subscription x period start). */
  async grantPeriod(
    tx: Tx,
    sub: { id: string; organizationId: string; currentPeriodStart: Date; currentPeriodEnd: Date },
    plan: { code: string; period: string; rolloverPeriods: number; includedCreditsCenti: number },
    amountCenti = plan.includedCreditsCenti,
    keySuffix = '',
  ): Promise<number> {
    if (amountCenti <= 0) return 0;
    const policy = await this.settings.get('credits.policy', {
      ORGANIZATION: sub.organizationId,
      PLAN: plan.code,
    });
    const expiresAt = policy.grantExpiryDays
      ? new Date(sub.currentPeriodStart.getTime() + policy.grantExpiryDays * 86_400_000)
      : this.lotExpiry(sub.currentPeriodEnd, plan);
    const { created } = await this.entry(tx, {
      organizationId: sub.organizationId,
      type: 'GRANT',
      amountCenti,
      idempotencyKey: `sub:${sub.id}:grant:${sub.currentPeriodStart.toISOString()}${keySuffix}`,
      subscriptionId: sub.id,
      expiresAt,
      reason: `${plan.code} credits for the period`,
    });
    return created ? amountCenti : 0;
  }

  /** Manual adjustment (credit.adjust). Negative adjustments can't overdraw. */
  async adjust(
    organizationId: string,
    actorUserId: string,
    body: {
      amountCenti: number;
      reason: string;
      isBonus: boolean;
      expiresAt?: Date;
      idempotencyKey?: string;
    },
  ): Promise<CreditLedger> {
    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx, organizationId);
      if (body.amountCenti < 0) {
        const bal = await this.balance(organizationId, tx);
        if (bal + body.amountCenti < 0)
          throw new AppError('UNPROCESSABLE', `Only ${bal / 100} credits available`, {
            balanceCenti: bal,
          });
      }
      const { row } = await this.entry(tx, {
        organizationId,
        type: 'ADJUSTMENT',
        amountCenti: body.amountCenti,
        idempotencyKey: body.idempotencyKey
          ? `adjust:${organizationId}:${body.idempotencyKey}`
          : `adjust:${organizationId}:${Date.now()}:${Math.random().toString(36).slice(2)}`,
        isBonus: body.isBonus,
        expiresAt: body.expiresAt ?? null,
        reason: body.reason,
        createdById: actorUserId,
      });
      await this.audit.record(
        {
          action: 'credits.adjusted',
          entityType: 'Organization',
          entityId: organizationId,
          actorUserId,
          onBehalfOfOrgId: organizationId,
          after: { amountCenti: body.amountCenti, isBonus: body.isBonus },
          reason: body.reason,
        },
        tx,
      );
      return row;
    });
  }

  /** Cron: write EXPIRY rows for expired lots with credits left. Returns rows written. */
  async expireDue(at = new Date()): Promise<number> {
    const orgs = await this.prisma.creditLedger.findMany({
      where: { expiresAt: { lte: at }, amountCenti: { gt: 0 } },
      distinct: ['organizationId'],
      select: { organizationId: true },
    });
    let written = 0;
    for (const { organizationId } of orgs) {
      await this.prisma.$transaction(async (tx) => {
        await this.lock(tx, organizationId);
        const lots = await this.lots(organizationId, tx);
        for (const lot of lots) {
          if (!lot.expiresAt || lot.expiresAt > at || lot.remaining <= 0) continue;
          const { created } = await this.entry(tx, {
            organizationId,
            type: 'EXPIRY',
            amountCenti: -lot.remaining,
            idempotencyKey: `expiry:${lot.id}`,
            reason: `Credits expired ${lot.expiresAt.toISOString().slice(0, 10)}`,
          });
          if (created) written++;
        }
      });
    }
    return written;
  }

  /** Rollover cap at renewal: expire carried-over credits above rolloverMaxCenti. */
  async applyRolloverCap(
    tx: Tx,
    organizationId: string,
    capCenti: number | null,
    subscriptionId: string,
    periodStart: Date,
  ): Promise<number> {
    if (capCenti === null) return 0;
    const bal = await this.balance(organizationId, tx, periodStart);
    const excess = bal - capCenti;
    if (excess <= 0) return 0;
    const { created } = await this.entry(tx, {
      organizationId,
      type: 'EXPIRY',
      amountCenti: -excess,
      idempotencyKey: `sub:${subscriptionId}:rollover-cap:${periodStart.toISOString()}`,
      subscriptionId,
      reason: 'Rollover above the plan cap',
    });
    return created ? excess : 0;
  }
}
