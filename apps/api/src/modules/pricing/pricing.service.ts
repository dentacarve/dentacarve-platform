/**
 * Catalogue (case types, tiers) + quotes over the @dd/shared pricing engine
 * with the effective PUBLISHED rule set for the organisation's currency
 * (FR-133..FR-137). Quotes are snapshots; the case stores the snapshot at
 * submit and never recalculates it (BR-41/BR-43).
 */
import { Inject, Injectable } from '@nestjs/common';
import {
  type CaseType,
  type PricingRule,
  type PricingRuleSet as RuleSetRow,
  type TurnaroundTier,
} from '@prisma/client';
import {
  arch,
  areConsecutive,
  type CaseTypeDto,
  creditsRequiredCenti,
  InputSlotSchema,
  localizeInputSlots,
  localizeRxForm,
  type PriceSnapshot,
  PricingError,
  type PublicCatalogDto,
  type PricingRuleSet,
  quote as runQuote,
  type QuoteResponse,
  RxFormSchema,
  selectRuleSet,
  translateText,
  type TierDto,
} from '@dd/shared';
import { z } from 'zod';
import { AppError } from '../../common/app-error';
import { contentLocale } from '../../common/request-context';
import { PRISMA, type Db } from '../../db/prisma.module';
import { CreditsService } from '../billing/credits.service';

const ACTIVE_FOR_CAPACITY = [
  'READY_FOR_ASSIGNMENT',
  'ASSIGNED',
  'IN_DESIGN',
  'IN_QC',
  'PREVIEW_PROCESSING',
  'REVISION_REQUESTED',
];

export interface QuoteContext {
  organizationId: string;
  caseTypeCode: string;
  tierCode: string;
  teeth: number[];
  units?: number;
  at?: Date;
}

export function toEngineSet(set: RuleSetRow & { rules: PricingRule[] }): PricingRuleSet {
  const u = <T>(v: T | null): T | undefined => (v === null ? undefined : v);
  return {
    id: set.id,
    code: set.code,
    version: set.version,
    currency: set.currency,
    effectiveFrom: set.effectiveFrom,
    effectiveTo: set.effectiveTo,
    rules: set.rules.map((r) =>
      r.kind === 'BASE'
        ? {
            id: r.id,
            kind: 'BASE' as const,
            label: u(r.label),
            caseTypeCode: r.caseTypeCode ?? '',
            tierCode: r.tierCode ?? '',
            planCode: u(r.planCode),
            countryCode: u(r.countryCode),
            organizationId: u(r.organizationId),
            basis: (r.basis ?? 'PER_UNIT') as 'PER_UNIT' | 'PER_ARCH' | 'PER_CASE',
            unitAmountMinor: r.unitAmountMinor ?? 0,
            minimumMinor: u(r.minimumMinor),
            active: r.active,
          }
        : {
            id: r.id,
            kind: 'MODIFIER' as const,
            code: r.code ?? r.id,
            label: r.label ?? r.code ?? 'Adjustment',
            caseTypeCode: u(r.caseTypeCode),
            tierCode: u(r.tierCode),
            planCode: u(r.planCode),
            countryCode: u(r.countryCode),
            organizationId: u(r.organizationId),
            adjustmentBps: u(r.adjustmentBps),
            adjustmentMinor: u(r.adjustmentMinor),
            fixedPer: (r.fixedPer ?? 'CASE') as 'CASE' | 'UNIT',
            priority: r.priority,
            stackGroup: r.stackGroup ?? 'default',
            minUnits: u(r.minUnits),
            active: r.active,
          },
    ),
  };
}

@Injectable()
export class PricingService {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    private readonly credits: CreditsService,
  ) {}

  async caseType(code: string): Promise<CaseType> {
    const ct = await this.prisma.caseType.findUnique({ where: { code } });
    if (!ct || !ct.enabled)
      throw new AppError('VALIDATION_FAILED', `Case type ${code} is not available`, [
        { path: 'caseTypeCode', message: 'Unknown or disabled' },
      ]);
    return ct;
  }

  async tier(code: string, ct?: CaseType): Promise<TurnaroundTier> {
    const t = await this.prisma.turnaroundTier.findUnique({ where: { code } });
    if (!t || !t.enabled)
      throw new AppError('VALIDATION_FAILED', `Turnaround ${code} is not available`, [
        { path: 'tierCode', message: 'Unknown or disabled' },
      ]);
    if (ct && !ct.eligibleTierCodes.includes(code))
      throw new AppError('VALIDATION_FAILED', `${t.name} is not offered for ${ct.name}`, [
        { path: 'tierCode', message: 'Not eligible' },
      ]);
    return t;
  }

  /** Units for pricing + tooth-chart validation (FR-056). */
  units(ct: CaseType, teeth: number[], explicit?: number): number {
    const unique = [...new Set(teeth)];
    if (unique.length !== teeth.length)
      throw new AppError('VALIDATION_FAILED', 'Each tooth can be selected once', [
        { path: 'teeth', message: 'Duplicate tooth' },
      ]);
    if (ct.basis === 'PER_UNIT') {
      const n = teeth.length || explicit || 0;
      if (ct.minUnits !== null && n < ct.minUnits)
        throw new AppError(
          'VALIDATION_FAILED',
          `${ct.name} needs at least ${ct.minUnits} tooth/teeth`,
          [{ path: 'teeth', message: 'Too few teeth' }],
        );
      if (ct.maxUnits !== null && n > ct.maxUnits)
        throw new AppError('VALIDATION_FAILED', `${ct.name} allows at most ${ct.maxUnits} teeth`, [
          { path: 'teeth', message: 'Too many teeth' },
        ]);
      if (ct.requiresConsecutiveTeeth && teeth.length > 0 && !areConsecutive(teeth))
        throw new AppError('VALIDATION_FAILED', `${ct.name} needs consecutive teeth on one arch`, [
          { path: 'teeth', message: 'Not consecutive' },
        ]);
      return Math.max(1, n);
    }
    if (ct.basis === 'PER_ARCH') {
      const arches = new Set(teeth.map((t) => arch(t))).size;
      const n = arches || explicit || 1;
      if (ct.maxUnits !== null && n > ct.maxUnits)
        throw new AppError('VALIDATION_FAILED', `${ct.name} allows at most ${ct.maxUnits} arches`, [
          { path: 'units', message: 'Too many' },
        ]);
      return n;
    }
    return 1;
  }

  async ruleSets(currency: string): Promise<PricingRuleSet[]> {
    const rows = await this.prisma.pricingRuleSet.findMany({
      where: { currency, status: 'PUBLISHED' },
      include: { rules: true },
    });
    return rows.map(toEngineSet);
  }

  async snapshot(ctx: QuoteContext): Promise<{
    snapshot: PriceSnapshot;
    units: number;
    caseType: CaseType;
    tier: TurnaroundTier;
    creditsCenti: number;
  }> {
    const org = await this.prisma.organization.findUniqueOrThrow({
      where: { id: ctx.organizationId },
    });
    const ct = await this.caseType(ctx.caseTypeCode);
    const tier = await this.tier(ctx.tierCode, ct);
    const units = this.units(ct, ctx.teeth, ctx.units);
    const sub = await this.prisma.subscription.findFirst({
      where: { organizationId: org.id, status: { in: ['ACTIVE', 'TRIALING'] } },
      include: { plan: { select: { code: true } } },
    });
    const at = ctx.at ?? new Date();
    try {
      const set = selectRuleSet(await this.ruleSets(org.billingCurrency), org.billingCurrency, at);
      const snapshot = runQuote(set, {
        caseTypeCode: ct.code,
        tierCode: tier.code,
        units,
        currency: org.billingCurrency,
        planCode: sub?.plan.code,
        countryCode: org.countryCode,
        organizationId: org.id,
        at,
      });
      return {
        snapshot,
        units,
        caseType: ct,
        tier,
        creditsCenti: creditsRequiredCenti(ct.creditWeightCenti, units),
      };
    } catch (e) {
      if (e instanceof PricingError)
        throw new AppError(
          'UNPROCESSABLE',
          e.code === 'NO_RULE_SET' ? `No price book for ${org.billingCurrency} yet` : e.message,
          { pricingError: e.code },
        );
      throw e;
    }
  }

  async quote(ctx: QuoteContext): Promise<QuoteResponse> {
    const main = await this.snapshot(ctx);
    const tiers = await this.tiers(main.caseType.code);
    const alternatives = [] as QuoteResponse['tiers'];
    for (const t of tiers) {
      try {
        const s = await this.snapshot({ ...ctx, tierCode: t.code });
        alternatives.push({
          tierCode: t.code,
          totalMinor: s.snapshot.totalMinor,
          available: t.available,
        });
      } catch {
        // tier without a price in this book: not offered
      }
    }
    const balance = await this.creditBalance(ctx.organizationId);
    const coverage = await this.credits.coverage({
      organizationId: ctx.organizationId,
      caseTypeCode: main.caseType.code,
      tierCode: main.tier.code,
      creditsRequiredCenti: main.creditsCenti,
      totalMinor: main.snapshot.totalMinor,
    });
    return {
      currency: main.snapshot.currency,
      totalMinor: main.snapshot.totalMinor,
      units: main.units,
      snapshot: main.snapshot,
      estimatedDueAt: new Date(Date.now() + main.tier.durationMinutes * 60_000).toISOString(),
      creditsRequiredCenti: main.creditsCenti,
      creditsAvailableCenti: balance,
      coverage: {
        status: coverage.status,
        coveredByCredits: coverage.coveredByCredits,
        debitCenti: coverage.debitCenti,
        shortfallCenti: coverage.shortfallCenti,
        payMinor: coverage.payMinor,
        reason: coverage.reason,
        memberDiscount: coverage.memberDiscount ?? null,
      },
      tiers: alternatives,
    };
  }

  /** Credit balance when the org has an active plan, else null (FR-125: balance = ledger sum). */
  async creditBalance(organizationId: string): Promise<number | null> {
    return this.credits.balanceIfPlan(organizationId);
  }

  async caseTypes(): Promise<CaseTypeDto[]> {
    const rows = await this.prisma.caseType.findMany({
      where: { enabled: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: {
        rxForms: { where: { publishedAt: { not: null } }, orderBy: { version: 'desc' }, take: 1 },
      },
    });
    const locale = contentLocale();
    return rows.map((c) => {
      const rx = c.rxForms[0];
      const form = rx ? RxFormSchema.safeParse(rx.schema) : null;
      return {
        id: c.id,
        code: c.code,
        name: translateText(c.translations, locale, 'name', c.name),
        category: c.category,
        basis: c.basis as CaseTypeDto['basis'],
        creditWeightCenti: c.creditWeightCenti,
        eligibleTierCodes: c.eligibleTierCodes,
        inputs: localizeInputSlots(
          z.array(InputSlotSchema).catch([]).parse(c.inputs),
          c.translations,
          locale,
        ),
        minUnits: c.minUnits,
        maxUnits: c.maxUnits,
        requiresConsecutiveTeeth: c.requiresConsecutiveTeeth,
        rxFormVersionId: rx?.id ?? null,
        rxForm: form?.success ? localizeRxForm(form.data, rx!.translations, locale) : null,
        icon: c.icon,
        sortOrder: c.sortOrder,
      };
    });
  }

  /**
   * Marketing catalogue (GET /v1/public/catalog): enabled case types and tiers
   * with list prices from the effective PUBLISHED price book for `currency`.
   * No organisation, plan or country: those overrides only apply in a quote.
   */
  async publicCatalog(currency: string, at = new Date()): Promise<PublicCatalogDto> {
    const [types, tiers, sets] = await Promise.all([
      this.prisma.caseType.findMany({
        where: { enabled: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.turnaroundTier.findMany({
        where: { enabled: true },
        orderBy: { sortOrder: 'asc' },
      }),
      this.ruleSets(currency),
    ]);
    let set: PricingRuleSet | null = null;
    try {
      set = selectRuleSet(sets, currency, at);
    } catch (e) {
      if (!(e instanceof PricingError)) throw e;
    }
    const enabledTiers = new Set(tiers.map((t) => t.code));
    const locale = contentLocale();
    return {
      currency,
      priced: set !== null,
      tiers: tiers.map((t) => ({
        code: t.code,
        name: translateText(t.translations, locale, 'name', t.name),
        durationMinutes: t.durationMinutes,
        minDurationMinutes: t.minDurationMinutes,
        calendar: t.calendar,
        sortOrder: t.sortOrder,
      })),
      caseTypes: types.map((c) => {
        const units = Math.max(1, c.minUnits ?? 1);
        const eligible = c.eligibleTierCodes.filter((code) => enabledTiers.has(code));
        const prices: PublicCatalogDto['caseTypes'][number]['prices'] = [];
        for (const tierCode of set ? eligible : []) {
          try {
            const s = runQuote(set!, { caseTypeCode: c.code, tierCode, units, currency, at });
            prices.push({ tierCode, totalMinor: s.totalMinor });
          } catch (e) {
            if (!(e instanceof PricingError)) throw e; // tier not priced in this book: omit it
          }
        }
        return {
          code: c.code,
          name: translateText(c.translations, locale, 'name', c.name),
          category: c.category,
          basis: c.basis as PublicCatalogDto['caseTypes'][number]['basis'],
          creditWeightCenti: c.creditWeightCenti,
          eligibleTierCodes: eligible,
          minUnits: c.minUnits,
          maxUnits: c.maxUnits,
          units,
          prices,
        };
      }),
    };
  }

  async tiers(caseTypeCode?: string): Promise<TierDto[]> {
    let eligible: string[] | null = null;
    if (caseTypeCode) eligible = (await this.caseType(caseTypeCode)).eligibleTierCodes;
    const rows = await this.prisma.turnaroundTier.findMany({
      where: { enabled: true, ...(eligible ? { code: { in: eligible } } : {}) },
      orderBy: { sortOrder: 'asc' },
    });
    const out: TierDto[] = [];
    for (const t of rows) {
      let available = true;
      if (t.capacityLimit !== null) {
        const active = await this.prisma.case.count({
          where: { tierId: t.id, status: { in: ACTIVE_FOR_CAPACITY } },
        });
        available = active < t.capacityLimit;
      }
      if (!available && t.whenFull === 'HIDE') continue;
      out.push({
        id: t.id,
        code: t.code,
        name: translateText(t.translations, contentLocale(), 'name', t.name),
        durationMinutes: t.durationMinutes,
        minDurationMinutes: t.minDurationMinutes,
        maxDurationMinutes: t.durationMinutes,
        calendar: t.calendar as TierDto['calendar'],
        available,
        nextAvailableAt: null,
      });
    }
    return out;
  }
}
