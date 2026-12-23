/**
 * Admin catalogue (FR-150..FR-158): case types, tiers, versioned pricing rule
 * sets (draft -> publish, effective dates, preview against a draft) and
 * workflow definitions (draft -> validate -> publish). Everything audited.
 * Published pricing sets and workflows are immutable: change = new version.
 */
import { Inject, Injectable } from '@nestjs/common';
import {
  type CaseType,
  type PricingRule,
  type PricingRuleSet,
  Prisma,
  type TurnaroundTier,
  type WorkflowDefinition as WfRow,
} from '@prisma/client';
import {
  type AdminCaseTypeDto,
  type AdminTierDto,
  DEFAULT_WORKFLOW,
  defaultQcChecklist,
  InputSlotSchema,
  isEffective,
  type PricingPreviewResponse,
  type PricingRuleDto,
  PricingRuleInputSchema,
  type PricingRuleSetDto,
  QcChecklistSchema,
  readTranslations,
  quote as runQuote,
  RxFormSchema,
  selectRuleSet,
  type WorkflowDefinition,
  WorkflowDefinitionSchema,
  type WorkflowDto,
  type WorkflowValidation,
  UNSPECIFIED_CASE_TYPE,
} from '@dd/shared';
import { z } from 'zod';
import { AppError } from '../../common/app-error';
import { carryTranslations, translationsInput } from '../../common/i18n/translations-json';
import { PRISMA, type Db } from '../../db/prisma.module';
import { AuditService } from '../audit/audit.service';
import { toEngineSet } from '../pricing/pricing.service';
import {
  type CreatePricingDraftRequestSchema,
  type PricingPreviewRequestSchema,
  type UpdatePricingDraftRequestSchema,
  type UpsertCaseTypeRequestSchema,
  type UpsertTierRequestSchema,
} from '@dd/shared';

type RuleIn = z.output<typeof PricingRuleInputSchema>;

/** Statuses the platform code moves cases into; a workflow must keep them. */
export const REQUIRED_STATUSES = [
  'DRAFT',
  'READY_FOR_ASSIGNMENT',
  'ASSIGNED',
  'IN_DESIGN',
  'IN_QC',
  'PREVIEW_PROCESSING',
  'PREVIEW_READY',
  'APPROVED',
  'AWAITING_PAYMENT',
  'PAYMENT_VERIFICATION',
  'PAID',
  'FILES_RELEASED',
  'CANCELLED',
];

/** Structural + platform checks beyond the Zod schema. Pure: exported for tests. */
export function validateWorkflow(
  raw: unknown,
  inUse: { status: string; count: number }[] = [],
): WorkflowValidation {
  const errors: WorkflowValidation['errors'] = [];
  const warnings: WorkflowValidation['warnings'] = [];
  const parsed = WorkflowDefinitionSchema.safeParse(raw);
  if (!parsed.success) {
    for (const i of parsed.error.issues)
      errors.push({ path: i.path.join('.') || '(root)', message: i.message });
    return { valid: false, errors, warnings };
  }
  const wf = parsed.data;
  const codes = new Set(wf.statuses.map((s) => s.code));
  for (const r of REQUIRED_STATUSES)
    if (!codes.has(r)) errors.push({ path: 'statuses', message: `Missing required status ${r}` });
  // Reachability from the initial status.
  const seen = new Set([wf.initialStatus]);
  const queue = [wf.initialStatus];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const t of wf.transitions)
      if (t.from === cur && !seen.has(t.to)) {
        seen.add(t.to);
        queue.push(t.to);
      }
  }
  wf.statuses.forEach((s, i) => {
    if (!seen.has(s.code))
      errors.push({
        path: `statuses.${i}`,
        message: `${s.code} is unreachable from ${wf.initialStatus}`,
      });
    const out = wf.transitions.filter((t) => t.from === s.code);
    if (s.terminal && out.length)
      warnings.push({
        path: `statuses.${i}`,
        message: `Terminal status ${s.code} has outgoing transitions`,
      });
    if (!s.terminal && out.length === 0)
      errors.push({
        path: `statuses.${i}`,
        message: `${s.code} is a dead end (not terminal, no transitions)`,
      });
  });
  const dup = new Set<string>();
  wf.transitions.forEach((t, i) => {
    const k = `${t.from}->${t.to}`;
    if (dup.has(k))
      warnings.push({ path: `transitions.${i}`, message: `Duplicate transition ${k}` });
    dup.add(k);
    if (!t.system && t.permissions.length === 0)
      errors.push({
        path: `transitions.${i}`,
        message: `${k} has no permissions and is not system`,
      });
  });
  // Payment gate (BR): files are only released after PAID.
  const intoReleased = wf.transitions.filter((t) => t.to === 'FILES_RELEASED');
  if (intoReleased.some((t) => t.from !== 'PAID'))
    errors.push({
      path: 'transitions',
      message: 'FILES_RELEASED may only be entered from PAID (payment gate)',
    });
  for (const s of wf.steps)
    if (s.locked && !s.enabled)
      errors.push({ path: 'steps', message: `Locked step ${s.code} cannot be disabled` });
  for (const u of inUse)
    if (!codes.has(u.status))
      warnings.push({
        path: 'statuses',
        message: `${u.count} case(s) on the current version are in ${u.status}, which this draft drops (they stay on their version)`,
      });
  return { valid: errors.length === 0, errors, warnings };
}

@Injectable()
export class CatalogAdminService {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    private readonly audit: AuditService,
  ) {}

  // ── case types ────────────────────────────────────────────────────

  private async caseTypeDto(ct: CaseType): Promise<AdminCaseTypeDto> {
    const rx = await this.prisma.rxFormVersion.findFirst({
      where: { caseTypeId: ct.id },
      orderBy: { version: 'desc' },
    });
    const inputs = z.array(InputSlotSchema).safeParse(ct.inputs);
    const qc = QcChecklistSchema.safeParse(ct.qcChecklist);
    const form = rx ? RxFormSchema.safeParse(rx.schema) : null;
    return {
      id: ct.id,
      code: ct.code,
      name: ct.name,
      category: ct.category,
      basis: ct.basis as AdminCaseTypeDto['basis'],
      enabled: ct.enabled,
      creditWeightCenti: ct.creditWeightCenti,
      eligibleTierCodes: ct.eligibleTierCodes,
      inputs: inputs.success ? inputs.data : [],
      minUnits: ct.minUnits,
      maxUnits: ct.maxUnits,
      requiresConsecutiveTeeth: ct.requiresConsecutiveTeeth,
      skill: ct.skill,
      qcChecklist: qc.success && qc.data.length ? qc.data : defaultQcChecklist(ct.category),
      icon: ct.icon,
      sortOrder: ct.sortOrder,
      rxForm: rx
        ? {
            id: rx.id,
            version: rx.version,
            schema: form?.success ? form.data : null,
            publishedAt: rx.publishedAt?.toISOString() ?? null,
            translations: readTranslations(rx.translations),
          }
        : null,
      translations: readTranslations(ct.translations),
      updatedAt: ct.updatedAt.toISOString(),
    };
  }

  async caseTypes(): Promise<AdminCaseTypeDto[]> {
    const rows = await this.prisma.caseType.findMany({
      // The hidden intake placeholder ("not chosen yet") is not a real product.
      where: { code: { not: UNSPECIFIED_CASE_TYPE } },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    return Promise.all(rows.map((r) => this.caseTypeDto(r)));
  }

  async caseType(code: string): Promise<AdminCaseTypeDto> {
    const ct = await this.prisma.caseType.findUnique({ where: { code } });
    if (!ct) throw new AppError('NOT_FOUND', 'Case type not found');
    return this.caseTypeDto(ct);
  }

  private async checkTiers(codes: string[]): Promise<void> {
    const found = await this.prisma.turnaroundTier.findMany({
      where: { code: { in: codes } },
      select: { code: true },
    });
    const missing = codes.filter((c) => !found.some((f) => f.code === c));
    if (missing.length)
      throw new AppError('VALIDATION_FAILED', `Unknown tier(s): ${missing.join(', ')}`, [
        { path: 'eligibleTierCodes', message: 'Unknown tier' },
      ]);
  }

  async upsertCaseType(
    actorId: string,
    code: string | null,
    body: z.output<typeof UpsertCaseTypeRequestSchema>,
  ): Promise<AdminCaseTypeDto> {
    const ctCode = code ?? body.code;
    if (!ctCode)
      throw new AppError('VALIDATION_FAILED', 'code is required', [
        { path: 'code', message: 'Required' },
      ]);
    if (body.minUnits && body.maxUnits && body.minUnits > body.maxUnits)
      throw new AppError('VALIDATION_FAILED', 'minUnits > maxUnits', [
        { path: 'minUnits', message: 'Must not exceed maxUnits' },
      ]);
    if (!body.inputs.some((i) => i.required))
      throw new AppError('VALIDATION_FAILED', 'At least one required input file', [
        { path: 'inputs', message: 'Mark one slot required' },
      ]);
    await this.checkTiers(body.eligibleTierCodes);
    const before = await this.prisma.caseType.findUnique({ where: { code: ctCode } });
    if (!code && before) throw new AppError('CONFLICT', `Case type ${ctCode} already exists`);
    if (code && !before) throw new AppError('NOT_FOUND', 'Case type not found');
    const data = {
      name: body.name,
      category: body.category,
      basis: body.basis,
      enabled: body.enabled,
      creditWeightCenti: body.creditWeightCenti,
      eligibleTierCodes: body.eligibleTierCodes,
      inputs: body.inputs as Prisma.InputJsonValue,
      minUnits: body.minUnits,
      maxUnits: body.maxUnits,
      requiresConsecutiveTeeth: body.requiresConsecutiveTeeth,
      skill: body.skill,
      icon: body.icon,
      sortOrder: body.sortOrder,
      ...(body.qcChecklist ? { qcChecklist: body.qcChecklist as Prisma.InputJsonValue } : {}),
      translations: translationsInput(body.translations),
    };
    const rxTranslations = translationsInput(body.rxFormTranslations);
    const ct = await this.prisma.$transaction(async (tx) => {
      const row = before
        ? await tx.caseType.update({ where: { id: before.id }, data })
        : await tx.caseType.create({ data: { code: ctCode, ...data } });
      if (body.rxForm) {
        const last = await tx.rxFormVersion.findFirst({
          where: { caseTypeId: row.id },
          orderBy: { version: 'desc' },
        });
        await tx.rxFormVersion.create({
          data: {
            caseTypeId: row.id,
            version: (last?.version ?? 0) + 1,
            schema: body.rxForm as Prisma.InputJsonValue,
            publishedAt: new Date(),
            createdById: actorId,
            // New version keeps the previous Rx translations unless new ones were sent.
            translations:
              body.rxFormTranslations === undefined
                ? carryTranslations(last?.translations)
                : rxTranslations,
          },
        });
      } else if (rxTranslations !== undefined) {
        // Translation-only edit: text, not rules, so the current version is updated in place.
        const last = await tx.rxFormVersion.findFirst({
          where: { caseTypeId: row.id },
          orderBy: { version: 'desc' },
        });
        if (last)
          await tx.rxFormVersion.update({
            where: { id: last.id },
            data: { translations: rxTranslations },
          });
      }
      return row;
    });
    await this.audit.record({
      action: before ? 'catalog.case_type.updated' : 'catalog.case_type.created',
      entityType: 'CaseType',
      entityId: ct.id,
      actorUserId: actorId,
      before: before ?? null,
      after: { ...data, rxFormPublished: Boolean(body.rxForm) },
      reason: body.reason ?? null,
    });
    return this.caseTypeDto(ct);
  }

  async toggleCaseType(
    actorId: string,
    code: string,
    enabled: boolean,
    reason?: string,
  ): Promise<AdminCaseTypeDto> {
    const ct = await this.prisma.caseType.findUnique({ where: { code } });
    if (!ct) throw new AppError('NOT_FOUND', 'Case type not found');
    const row = await this.prisma.caseType.update({ where: { id: ct.id }, data: { enabled } });
    await this.audit.record({
      action: enabled ? 'catalog.case_type.enabled' : 'catalog.case_type.disabled',
      entityType: 'CaseType',
      entityId: ct.id,
      actorUserId: actorId,
      before: { enabled: ct.enabled },
      after: { enabled },
      reason: reason ?? null,
    });
    return this.caseTypeDto(row);
  }

  // ── tiers ─────────────────────────────────────────────────────────

  private tierDto(t: TurnaroundTier): AdminTierDto {
    return {
      id: t.id,
      code: t.code,
      name: t.name,
      durationMinutes: t.durationMinutes,
      minDurationMinutes: t.minDurationMinutes,
      calendar: t.calendar,
      timeZone: t.timeZone,
      capacityLimit: t.capacityLimit,
      whenFull: t.whenFull,
      priceMultiplierBps: t.priceMultiplierBps,
      enabled: t.enabled,
      sortOrder: t.sortOrder,
      translations: readTranslations(t.translations),
    };
  }

  async tiers(): Promise<AdminTierDto[]> {
    return (
      await this.prisma.turnaroundTier.findMany({
        orderBy: [{ sortOrder: 'asc' }, { durationMinutes: 'asc' }],
      })
    ).map((t) => this.tierDto(t));
  }

  async upsertTier(
    actorId: string,
    code: string | null,
    body: z.output<typeof UpsertTierRequestSchema>,
  ): Promise<AdminTierDto> {
    const tCode = code ?? body.code;
    if (!tCode)
      throw new AppError('VALIDATION_FAILED', 'code is required', [
        { path: 'code', message: 'Required' },
      ]);
    const before = await this.prisma.turnaroundTier.findUnique({ where: { code: tCode } });
    if (!code && before) throw new AppError('CONFLICT', `Tier ${tCode} already exists`);
    if (code && !before) throw new AppError('NOT_FOUND', 'Tier not found');
    const { code: _c, translations, reason, ...rest } = body;
    void _c;
    const data = { ...rest, translations: translationsInput(translations) };
    const row = before
      ? await this.prisma.turnaroundTier.update({ where: { id: before.id }, data })
      : await this.prisma.turnaroundTier.create({ data: { code: tCode, ...data } });
    await this.audit.record({
      action: before ? 'catalog.tier.updated' : 'catalog.tier.created',
      entityType: 'TurnaroundTier',
      entityId: row.id,
      actorUserId: actorId,
      before: before ? this.tierDto(before) : null,
      after: this.tierDto(row),
      reason: reason ?? null,
    });
    return this.tierDto(row);
  }

  async toggleTier(
    actorId: string,
    code: string,
    enabled: boolean,
    reason?: string,
  ): Promise<AdminTierDto> {
    const t = await this.prisma.turnaroundTier.findUnique({ where: { code } });
    if (!t) throw new AppError('NOT_FOUND', 'Tier not found');
    const row = await this.prisma.turnaroundTier.update({ where: { id: t.id }, data: { enabled } });
    await this.audit.record({
      action: enabled ? 'catalog.tier.enabled' : 'catalog.tier.disabled',
      entityType: 'TurnaroundTier',
      entityId: t.id,
      actorUserId: actorId,
      before: { enabled: t.enabled },
      after: { enabled },
      reason: reason ?? null,
    });
    return this.tierDto(row);
  }

  // ── pricing rule sets ─────────────────────────────────────────────

  private ruleDto(r: PricingRule): PricingRuleDto {
    return {
      id: r.id,
      kind: r.kind as PricingRuleDto['kind'],
      code: r.code,
      label: r.label,
      caseTypeCode: r.caseTypeCode,
      tierCode: r.tierCode,
      planCode: r.planCode,
      countryCode: r.countryCode,
      organizationId: r.organizationId,
      basis: r.basis as PricingRuleDto['basis'],
      unitAmountMinor: r.unitAmountMinor,
      minimumMinor: r.minimumMinor,
      adjustmentBps: r.adjustmentBps,
      adjustmentMinor: r.adjustmentMinor,
      fixedPer: r.fixedPer as PricingRuleDto['fixedPer'],
      priority: r.priority,
      stackGroup: r.stackGroup,
      minUnits: r.minUnits,
      active: r.active,
    };
  }

  private setDto(
    s: PricingRuleSet & { rules?: PricingRule[]; _count?: { rules: number } },
    withRules = false,
  ): PricingRuleSetDto {
    return {
      id: s.id,
      code: s.code,
      version: s.version,
      currency: s.currency,
      status: s.status as PricingRuleSetDto['status'],
      effectiveFrom: s.effectiveFrom.toISOString(),
      effectiveTo: s.effectiveTo?.toISOString() ?? null,
      notes: s.notes,
      publishedAt: s.publishedAt?.toISOString() ?? null,
      ruleCount: s._count?.rules ?? s.rules?.length ?? 0,
      ...(withRules && s.rules ? { rules: s.rules.map((r) => this.ruleDto(r)) } : {}),
      createdAt: s.createdAt.toISOString(),
    };
  }

  async ruleSets(q: {
    code?: string;
    currency?: string;
    status?: string;
  }): Promise<PricingRuleSetDto[]> {
    const rows = await this.prisma.pricingRuleSet.findMany({
      where: {
        ...(q.code ? { code: q.code } : {}),
        ...(q.currency ? { currency: q.currency } : {}),
        ...(q.status ? { status: q.status } : {}),
      },
      include: { _count: { select: { rules: true } } },
      orderBy: [{ code: 'asc' }, { version: 'desc' }],
    });
    return rows.map((r) => this.setDto(r));
  }

  async ruleSet(id: string): Promise<PricingRuleSetDto> {
    const s = await this.prisma.pricingRuleSet.findUnique({
      where: { id },
      include: { rules: { orderBy: [{ kind: 'asc' }, { priority: 'asc' }] } },
    });
    if (!s) throw new AppError('NOT_FOUND', 'Rule set not found');
    return this.setDto(s, true);
  }

  private ruleData(r: RuleIn): Omit<Prisma.PricingRuleCreateManyInput, 'ruleSetId'> {
    if (r.kind === 'BASE' && (!r.caseTypeCode || !r.tierCode || r.unitAmountMinor === null))
      throw new AppError(
        'VALIDATION_FAILED',
        'BASE rules need caseTypeCode, tierCode and unitAmountMinor',
      );
    if (r.kind === 'MODIFIER' && r.adjustmentBps === null && r.adjustmentMinor === null)
      throw new AppError(
        'VALIDATION_FAILED',
        'MODIFIER rules need adjustmentBps or adjustmentMinor',
      );
    return { ...r };
  }

  async createDraft(
    actorId: string,
    body: z.output<typeof CreatePricingDraftRequestSchema>,
  ): Promise<PricingRuleSetDto> {
    if (body.effectiveTo && body.effectiveTo <= body.effectiveFrom)
      throw new AppError('VALIDATION_FAILED', 'effectiveTo must be after effectiveFrom', [
        { path: 'effectiveTo', message: 'After effectiveFrom' },
      ]);
    const latest = await this.prisma.pricingRuleSet.findFirst({
      where: { code: body.code },
      orderBy: { version: 'desc' },
      include: { rules: true },
    });
    if (latest && latest.currency !== body.currency)
      throw new AppError('VALIDATION_FAILED', `${body.code} is a ${latest.currency} price book`);
    const copy = body.rules === undefined && body.copyFromLatest !== false;
    const rules: Omit<Prisma.PricingRuleCreateManyInput, 'ruleSetId'>[] = body.rules
      ? body.rules.map((r) => this.ruleData(r))
      : copy && latest
        ? latest.rules.map(({ id: _i, ruleSetId: _s, createdAt: _c, ...r }) => r)
        : [];
    const set = await this.prisma.$transaction(async (tx) => {
      const s = await tx.pricingRuleSet.create({
        data: {
          code: body.code,
          version: (latest?.version ?? 0) + 1,
          currency: body.currency,
          status: 'DRAFT',
          effectiveFrom: body.effectiveFrom,
          effectiveTo: body.effectiveTo,
          notes: body.notes ?? null,
          createdById: actorId,
        },
      });
      if (rules.length)
        await tx.pricingRule.createMany({ data: rules.map((r) => ({ ...r, ruleSetId: s.id })) });
      return s;
    });
    await this.audit.record({
      action: 'pricing.draft.created',
      entityType: 'PricingRuleSet',
      entityId: set.id,
      actorUserId: actorId,
      after: {
        code: set.code,
        version: set.version,
        rules: rules.length,
        copiedFrom: copy ? (latest?.id ?? null) : null,
      },
    });
    return this.ruleSet(set.id);
  }

  private async draft(id: string): Promise<PricingRuleSet> {
    const s = await this.prisma.pricingRuleSet.findUnique({ where: { id } });
    if (!s) throw new AppError('NOT_FOUND', 'Rule set not found');
    if (s.status !== 'DRAFT')
      throw new AppError(
        'PRECONDITION_FAILED',
        'Published rule sets are immutable — create a new draft',
      );
    return s;
  }

  async updateDraft(
    actorId: string,
    id: string,
    body: z.output<typeof UpdatePricingDraftRequestSchema>,
  ): Promise<PricingRuleSetDto> {
    const s = await this.draft(id);
    const from = body.effectiveFrom ?? s.effectiveFrom;
    const to = body.effectiveTo === undefined ? s.effectiveTo : body.effectiveTo;
    if (to && to <= from)
      throw new AppError('VALIDATION_FAILED', 'effectiveTo must be after effectiveFrom');
    await this.prisma.$transaction(async (tx) => {
      await tx.pricingRuleSet.update({
        where: { id },
        data: {
          effectiveFrom: from,
          effectiveTo: to,
          ...(body.notes !== undefined ? { notes: body.notes } : {}),
        },
      });
      if (body.rules) {
        await tx.pricingRule.deleteMany({ where: { ruleSetId: id } });
        if (body.rules.length)
          await tx.pricingRule.createMany({
            data: body.rules.map((r) => ({ ...this.ruleData(r), ruleSetId: id })),
          });
      }
    });
    await this.audit.record({
      action: 'pricing.draft.updated',
      entityType: 'PricingRuleSet',
      entityId: id,
      actorUserId: actorId,
      after: { effectiveFrom: from, effectiveTo: to, rules: body.rules?.length ?? null },
    });
    return this.ruleSet(id);
  }

  async publishRuleSet(actorId: string, id: string, reason?: string): Promise<PricingRuleSetDto> {
    const s = await this.draft(id);
    const rules = await this.prisma.pricingRule.findMany({ where: { ruleSetId: id } });
    if (!rules.some((r) => r.kind === 'BASE' && r.active))
      throw new AppError('UNPROCESSABLE', 'A price book needs at least one active BASE rule');
    // Every enabled case type x eligible tier should have a base price (warn via error when none at all).
    const missing: string[] = [];
    for (const ct of await this.prisma.caseType.findMany({ where: { enabled: true } }))
      for (const t of ct.eligibleTierCodes)
        if (
          !rules.some(
            (r) => r.kind === 'BASE' && r.active && r.caseTypeCode === ct.code && r.tierCode === t,
          )
        )
          missing.push(`${ct.code}/${t}`);
    const updated = await this.prisma.pricingRuleSet.update({
      where: { id },
      data: { status: 'PUBLISHED', publishedAt: new Date() },
    });
    await this.audit.record({
      action: 'pricing.published',
      entityType: 'PricingRuleSet',
      entityId: id,
      actorUserId: actorId,
      after: {
        code: s.code,
        version: s.version,
        effectiveFrom: s.effectiveFrom,
        effectiveTo: s.effectiveTo,
        missingBasePrices: missing,
      },
      reason: reason ?? null,
    });
    return this.setDto({ ...updated, rules });
  }

  async archiveRuleSet(actorId: string, id: string, reason?: string): Promise<PricingRuleSetDto> {
    const s = await this.prisma.pricingRuleSet.findUnique({ where: { id } });
    if (!s) throw new AppError('NOT_FOUND', 'Rule set not found');
    const updated = await this.prisma.pricingRuleSet.update({
      where: { id },
      data: { status: 'ARCHIVED' },
    });
    await this.audit.record({
      action: 'pricing.archived',
      entityType: 'PricingRuleSet',
      entityId: id,
      actorUserId: actorId,
      before: { status: s.status },
      reason: reason ?? null,
    });
    return this.setDto(updated);
  }

  /** Quote against a rule set (usually a draft) and compare with what's live. */
  async preview(
    id: string,
    body: z.output<typeof PricingPreviewRequestSchema>,
  ): Promise<PricingPreviewResponse> {
    const s = await this.prisma.pricingRuleSet.findUnique({
      where: { id },
      include: { rules: true },
    });
    if (!s) throw new AppError('NOT_FOUND', 'Rule set not found');
    const at = body.at ?? (isEffective(s, new Date()) ? new Date() : s.effectiveFrom);
    const input = {
      caseTypeCode: body.caseTypeCode,
      tierCode: body.tierCode,
      units: body.units,
      currency: s.currency,
      planCode: body.planCode,
      countryCode: body.countryCode,
      organizationId: body.organizationId,
      at,
    };
    let snap;
    try {
      snap = runQuote(toEngineSet(s), input);
    } catch (e) {
      throw new AppError('UNPROCESSABLE', (e as Error).message);
    }
    let published: number | null = null;
    try {
      const live = (
        await this.prisma.pricingRuleSet.findMany({
          where: { currency: s.currency, status: 'PUBLISHED' },
          include: { rules: true },
        })
      ).map(toEngineSet);
      published = runQuote(selectRuleSet(live, s.currency, new Date()), {
        ...input,
        at: new Date(),
      }).totalMinor;
    } catch {
      published = null;
    }
    return {
      ruleSetId: s.id,
      currency: s.currency,
      totalMinor: snap.totalMinor,
      snapshot: snap as unknown as Record<string, unknown>,
      publishedTotalMinor: published,
    };
  }

  // ── workflows ─────────────────────────────────────────────────────

  private wfStatus(w: WfRow): WorkflowDto['status'] {
    return !w.publishedAt ? 'DRAFT' : w.active ? 'PUBLISHED' : 'RETIRED';
  }

  private async wfDto(w: WfRow): Promise<WorkflowDto> {
    const parsed = WorkflowDefinitionSchema.safeParse(w.definition);
    return {
      id: w.id,
      code: w.code,
      version: w.version,
      name: w.name,
      caseTypeCode: w.caseTypeCode,
      status: this.wfStatus(w),
      active: w.active,
      publishedAt: w.publishedAt?.toISOString() ?? null,
      caseCount: await this.prisma.case.count({ where: { workflowDefinitionId: w.id } }),
      definition: parsed.success ? parsed.data : (w.definition as unknown as WorkflowDefinition),
      createdAt: w.createdAt.toISOString(),
    };
  }

  async workflows(): Promise<WorkflowDto[]> {
    const rows = await this.prisma.workflowDefinition.findMany({
      orderBy: [{ code: 'asc' }, { version: 'desc' }],
    });
    return Promise.all(rows.map((r) => this.wfDto(r)));
  }

  async workflow(id: string): Promise<WorkflowDto> {
    const w = await this.prisma.workflowDefinition.findUnique({ where: { id } });
    if (!w) throw new AppError('NOT_FOUND', 'Workflow not found');
    return this.wfDto(w);
  }

  async createWorkflowDraft(
    actorId: string,
    body: { code: string; caseTypeCode: string | null; definition?: unknown },
  ): Promise<WorkflowDto> {
    const latest = await this.prisma.workflowDefinition.findFirst({
      where: { code: body.code },
      orderBy: { version: 'desc' },
    });
    const version = (latest?.version ?? 0) + 1;
    const base = (body.definition ?? latest?.definition ?? DEFAULT_WORKFLOW) as Record<
      string,
      unknown
    >;
    const definition: Record<string, unknown> = { ...base, code: body.code, version };
    const w = await this.prisma.workflowDefinition.create({
      data: {
        code: body.code,
        version,
        name: typeof definition.name === 'string' ? definition.name : body.code,
        caseTypeCode: body.caseTypeCode ?? latest?.caseTypeCode ?? null,
        definition: definition as Prisma.InputJsonValue,
        active: false,
        publishedAt: null,
        createdById: actorId,
      },
    });
    await this.audit.record({
      action: 'workflow.draft.created',
      entityType: 'WorkflowDefinition',
      entityId: w.id,
      actorUserId: actorId,
      after: { code: w.code, version },
    });
    return this.wfDto(w);
  }

  private async wfDraft(id: string): Promise<WfRow> {
    const w = await this.prisma.workflowDefinition.findUnique({ where: { id } });
    if (!w) throw new AppError('NOT_FOUND', 'Workflow not found');
    if (w.publishedAt)
      throw new AppError(
        'PRECONDITION_FAILED',
        'Published workflows are immutable — create a new draft',
      );
    return w;
  }

  async updateWorkflowDraft(
    actorId: string,
    id: string,
    definition: unknown,
  ): Promise<WorkflowDto> {
    const w = await this.wfDraft(id);
    const def: Record<string, unknown> = {
      ...(definition as Record<string, unknown>),
      code: w.code,
      version: w.version,
    };
    const updated = await this.prisma.workflowDefinition.update({
      where: { id },
      data: {
        definition: def as Prisma.InputJsonValue,
        name: typeof def.name === 'string' ? def.name : w.name,
      },
    });
    await this.audit.record({
      action: 'workflow.draft.updated',
      entityType: 'WorkflowDefinition',
      entityId: id,
      actorUserId: actorId,
    });
    return this.wfDto(updated);
  }

  private async inUse(code: string): Promise<{ status: string; count: number }[]> {
    const live = await this.prisma.workflowDefinition.findMany({
      where: { code, active: true, publishedAt: { not: null } },
      select: { id: true },
    });
    const g = await this.prisma.case.groupBy({
      by: ['status'],
      where: { workflowDefinitionId: { in: live.map((l) => l.id) } },
      _count: { _all: true },
    });
    return g.map((x) => ({ status: x.status, count: x._count._all }));
  }

  async validateWorkflowDraft(id: string): Promise<WorkflowValidation> {
    const w = await this.prisma.workflowDefinition.findUnique({ where: { id } });
    if (!w) throw new AppError('NOT_FOUND', 'Workflow not found');
    return validateWorkflow(w.definition, await this.inUse(w.code));
  }

  /** Publish: validate, then this version becomes the one new cases bind to (others of the code retire). */
  async publishWorkflow(actorId: string, id: string, reason?: string): Promise<WorkflowDto> {
    const w = await this.wfDraft(id);
    const v = validateWorkflow(w.definition, await this.inUse(w.code));
    if (!v.valid)
      throw new AppError('UNPROCESSABLE', 'The workflow is not valid', {
        errors: v.errors,
        warnings: v.warnings,
      });
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.workflowDefinition.updateMany({
        where: { code: w.code, id: { not: w.id }, active: true },
        data: { active: false },
      });
      return tx.workflowDefinition.update({
        where: { id },
        data: { active: true, publishedAt: new Date() },
      });
    });
    await this.audit.record({
      action: 'workflow.published',
      entityType: 'WorkflowDefinition',
      entityId: id,
      actorUserId: actorId,
      after: { code: w.code, version: w.version, warnings: v.warnings },
      reason: reason ?? null,
    });
    return this.wfDto(updated);
  }
}
