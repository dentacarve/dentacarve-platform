/**
 * Orders and cases (FR-020..FR-031, FR-095..FR-104): create (1..n cases per
 * order), drafts, submit (price snapshot + SLA), customer review actions,
 * staff transitions, design versions, timeline and the paid-only bundle.
 */
import { Inject, Injectable } from '@nestjs/common';
import { type Case, Prisma } from '@prisma/client';
import {
  type ApproveRequest,
  type OpenPayment,
  type CaseBundleResponse,
  type CaseDetail,
  type CaseFileDto,
  type CaseListQuery,
  type CaseNoteDto,
  type CaseSummary,
  type CommentDto,
  type CreateCaseNoteRequest,
  type CreateCaseRequest,
  type CreateIntakeRequest,
  type CreateDesignVersionRequest,
  type CreateOrderCase,
  type DesignVersionDetail,
  type Paginated,
  type RequestChangesRequest,
  localizedStatusLabel,
  localizeRxForm,
  RxFormSchema,
  translateText,
  type SubmitCaseRequest,
  type UpdateCaseRequest,
  UNSPECIFIED_CASE_TYPE,
  UNSPECIFIED_CASE_TYPE_SEED,
  validateRx,
  isCustomerActivity,
} from '@dd/shared';
import { FieldCryptoService, PATIENT_REF_FIELD } from '../../infra/crypto/field-crypto';
import { AppError } from '../../common/app-error';
import { contentLocale, currentContext } from '../../common/request-context';
import { type AccessContext } from '../../common/auth.decorators';
import { PRISMA, type Db } from '../../db/prisma.module';
import { STORAGE, type Storage } from '../../infra/storage/storage';
import { AuditService } from '../audit/audit.service';
import { CreditsService } from '../billing/credits.service';
import { SettingsService } from '../config-centre/settings.service';
import { PricingService } from '../pricing/pricing.service';
import { PreviewService } from './preview.service';
import { type Actor, SYSTEM, WorkflowService } from './workflow.service';
import { resolveReviewAttachments } from './review-attachments';
import { logger } from '../../common/logger';
import { AiDraftService } from '../scan-analysis/ai-draft.service';
import { AnalyticsService } from '../analytics/analytics.service';
import { ScanAnalysisService } from '../scan-analysis/scan-analysis.service';

const caseInclude = {
  caseType: { select: { code: true, name: true, translations: true } },
  tier: { select: { code: true, name: true, durationMinutes: true, translations: true } },
  teeth: { select: { fdi: true }, orderBy: { fdi: 'asc' } },
} satisfies Prisma.CaseInclude;
type CaseRow = Prisma.CaseGetPayload<{ include: typeof caseInclude }>;

/** Customers always see their own prices; staff only with price.view (designers/QC don't). */
export function seesPrices(access: AccessContext): boolean {
  return !access.isStaff || access.permissions.has('price.view');
}

/** Statuses in which the customer may still add/replace input files. */
export const INPUT_EDITABLE = ['DRAFT', 'ON_HOLD'];
/** Final files unlock once the case is paid (BR-01). */
export const RELEASED = ['PAID', 'FILES_RELEASED', 'COMPLETED', 'REMAKE_REQUESTED', 'CLOSED'];

export function fileDto(f: Prisma.CaseFileGetPayload<object>, caseStatus: string): CaseFileDto {
  return {
    id: f.id,
    kind: f.kind as CaseFileDto['kind'],
    slot: f.slot,
    displayName: f.displayName,
    sizeBytes: Number(f.sizeBytes),
    contentType: f.contentType,
    uploadStatus: f.uploadStatus,
    processingStatus: f.processingStatus,
    designVersionId: f.designVersionId,
    locked:
      f.kind.startsWith('OUTPUT_') || f.kind === 'CASE_SUMMARY_PDF'
        ? !RELEASED.includes(caseStatus)
        : false,
    sha256: f.sha256,
    createdAt: f.createdAt.toISOString(),
  };
}

function actorOf(userId: string, access: AccessContext): Actor {
  return { userId, permissions: access.permissions };
}

@Injectable()
export class CasesService {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    @Inject(STORAGE) private readonly storage: Storage,
    private readonly audit: AuditService,
    private readonly pricing: PricingService,
    private readonly workflow: WorkflowService,
    private readonly settings: SettingsService,
    private readonly credits: CreditsService,
    private readonly previews: PreviewService,
    private readonly crypto: FieldCryptoService,
    // Phase 4: scan pre-check gate + AI prep package on submit.
    private readonly scanAnalysis: ScanAnalysisService,
    private readonly aiDrafts: AiDraftService,
    // Event layer: server-side conversions.
    private readonly analytics: AnalyticsService,
  ) {}

  /** PHI columns are written encrypted (+ blind index for exact-match search). */
  private sealedPatientRef(v: string | null | undefined) {
    return {
      patientReference: this.crypto.encryptOpt(v, PATIENT_REF_FIELD),
      patientReferenceHash: v ? this.crypto.blindIndex(v, PATIENT_REF_FIELD) : null,
    };
  }

  // ── helpers ──────────────────────────────────────────────────────

  private async nextReference(tx: Prisma.TransactionClient): Promise<string> {
    const [row] = await tx.$queryRaw<{ n: bigint }[]>`SELECT nextval('case_reference_seq') AS n`;
    return `DF-${row!.n.toString()}`;
  }

  private async listOptions(): Promise<Record<string, string[]>> {
    const rows = await this.prisma.referenceListItem.findMany({
      where: { active: true },
      select: { listCode: true, code: true },
    });
    const out: Record<string, string[]> = {};
    for (const r of rows) (out[r.listCode] ??= []).push(r.code);
    return out;
  }

  private async checkRx(
    rxFormVersionId: string | null,
    rx: Record<string, unknown>,
    full: boolean,
  ): Promise<void> {
    if (!rxFormVersionId) return;
    const v = await this.prisma.rxFormVersion.findUnique({ where: { id: rxFormVersionId } });
    const form = v ? RxFormSchema.safeParse(v.schema) : null;
    if (!form?.success) return;
    // Labels in the caller's language, so the issue text matches what they see.
    const localized = localizeRxForm(form.data, v!.translations, contentLocale());
    const issues = validateRx(localized, rx, await this.listOptions()).filter(
      (i) => full || !i.message.endsWith('is required'),
    );
    if (issues.length)
      throw new AppError(
        'VALIDATION_FAILED',
        issues[0]!.message,
        issues.map((i) => ({ path: `rx.${i.field}`, message: i.message })),
      );
  }

  private async summary(c: CaseRow, access: AccessContext): Promise<CaseSummary> {
    const { label, category } = await this.workflow.label(c, !access.isStaff);
    const locale = contentLocale();
    return {
      id: c.id,
      reference: c.reference,
      organizationId: c.organizationId,
      orderId: c.orderId,
      caseTypeCode: c.caseType.code,
      caseTypeName: translateText(c.caseType.translations, locale, 'name', c.caseType.name),
      tierCode: c.tier.code,
      tierName: translateText(c.tier.translations, locale, 'name', c.tier.name),
      status: c.status,
      statusLabel: access.isStaff ? label : localizedStatusLabel(c.status, locale, label),
      statusCategory: category,
      teeth: c.teeth.map((t) => t.fdi),
      slaDueAt: c.slaDueAt?.toISOString() ?? null,
      // Designer/QC staff never see prices (role has no price.view).
      amountMinor: seesPrices(access) ? c.amountMinor : null,
      currency: seesPrices(access) ? c.currency : null,
      // FR-026: patient reference only for the customer organisation (or staff allowed to see it).
      ...(!access.isStaff || access.permissions.has('case.patient_reference.view')
        ? { patientReference: this.crypto.decryptOpt(c.patientReference, PATIENT_REF_FIELD) }
        : {}),
      intakeChannel: c.intakeChannel,
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    };
  }

  private async load(caseId: string): Promise<CaseRow> {
    const c = await this.prisma.case.findUnique({ where: { id: caseId }, include: caseInclude });
    if (!c) throw new AppError('NOT_FOUND', 'Case not found');
    return c;
  }

  // ── create ───────────────────────────────────────────────────────

  private async prepare(
    orgId: string,
    input: CreateOrderCase,
    opts: { allowNoTeeth?: boolean } = {},
  ) {
    const teeth = input.teeth.map((t) => t.fdi);
    const ct = await this.pricing.caseType(input.caseTypeCode);
    const tier = await this.pricing.tier(input.tierCode, ct);
    // Phase 4 intake drafts (WhatsApp) may arrive without a tooth chart: price the
    // minimum until the dentist completes the draft (updateDraft / submit re-validate).
    const placeholderUnits =
      opts.allowNoTeeth && teeth.length === 0 ? Math.max(1, ct.minUnits ?? 1) : undefined;
    this.pricing.units(ct, teeth, placeholderUnits);
    const rx = await this.prisma.rxFormVersion.findFirst({
      where: { caseTypeId: ct.id, publishedAt: { not: null } },
      orderBy: { version: 'desc' },
    });
    await this.checkRx(rx?.id ?? null, input.rx, false);
    if (input.prescriberUserId) {
      const m = await this.prisma.membership.findFirst({
        where: { userId: input.prescriberUserId, organizationId: orgId, status: 'ACTIVE' },
      });
      if (!m)
        throw new AppError(
          'VALIDATION_FAILED',
          'Prescriber must be a member of this organisation',
          [{ path: 'prescriberUserId', message: 'Not a member' }],
        );
    }
    const q = await this.pricing.snapshot({
      organizationId: orgId,
      caseTypeCode: ct.code,
      tierCode: tier.code,
      teeth,
      units: placeholderUnits,
    });
    return { ct, tier, rx, q, workflowId: await this.workflow.activeDefinitionId(ct.code) };
  }

  async createOrder(
    userId: string,
    access: AccessContext,
    cases: CreateOrderCase[],
    opts: { channel?: string; idempotencyKey?: string; allowNoTeeth?: boolean } = {},
  ): Promise<{ orderId: string; cases: CaseDetail[] }> {
    const orgId = access.orgId!;
    const key = opts.idempotencyKey ? `${userId}:${opts.idempotencyKey}` : null;
    if (key) {
      const prior = await this.prisma.order.findUnique({
        where: { idempotencyKey: key },
        include: { cases: { select: { id: true }, orderBy: { createdAt: 'asc' } } },
      });
      if (prior)
        return {
          orderId: prior.id,
          cases: await Promise.all(prior.cases.map((c) => this.detail(c.id, userId, access))),
        };
    }
    const prepared: Array<
      { input: CreateOrderCase } & Awaited<ReturnType<CasesService['prepare']>>
    > = [];
    for (const input of cases)
      prepared.push({
        input,
        ...(await this.prepare(orgId, input, { allowNoTeeth: opts.allowNoTeeth })),
      });
    const channel = opts.channel ?? 'MOBILE';
    let order;
    try {
      order = await this.prisma.$transaction(async (tx) => {
        const o = await tx.order.create({
          data: {
            organizationId: orgId,
            channel,
            createdById: userId,
            createdByStaff: access.isStaff,
            idempotencyKey: key,
          },
        });
        for (const p of prepared) {
          const reference = await this.nextReference(tx);
          const c = await tx.case.create({
            data: {
              reference,
              orderId: o.id,
              organizationId: orgId,
              prescriberUserId: p.input.prescriberUserId ?? (access.isStaff ? null : userId),
              ...this.sealedPatientRef(p.input.patientReference),
              endClientName: p.input.endClientName ?? null,
              caseTypeId: p.ct.id,
              rxFormVersionId: p.rx?.id ?? null,
              rx: this.crypto.sealRx(
                p.input.rx as Record<string, unknown>,
              ) as Prisma.InputJsonValue,
              tierId: p.tier.id,
              workflowDefinitionId: p.workflowId,
              intakeChannel: channel,
              priceSnapshot: p.q.snapshot as unknown as Prisma.InputJsonValue,
              amountMinor: p.q.snapshot.totalMinor,
              currency: p.q.snapshot.currency,
              creditsCenti: p.q.creditsCenti,
              createdById: userId,
              teeth: { create: p.input.teeth.map((t) => ({ fdi: t.fdi, role: t.role })) },
            },
          });
          await tx.caseStatusEvent.create({
            data: {
              caseId: c.id,
              fromStatus: null,
              toStatus: c.status,
              actorId: userId,
              requestId: currentContext()?.requestId ?? null,
            },
          });
          await this.audit.record(
            {
              action: 'case.created',
              entityType: 'Case',
              entityId: c.id,
              actorUserId: userId,
              onBehalfOfOrgId: orgId,
              after: {
                reference,
                caseTypeCode: p.ct.code,
                tierCode: p.tier.code,
                teeth: p.input.teeth.map((t) => t.fdi),
                amountMinor: p.q.snapshot.totalMinor,
              },
            },
            tx,
          );
        }
        await this.audit.record(
          {
            action: 'order.created',
            entityType: 'Order',
            entityId: o.id,
            actorUserId: userId,
            onBehalfOfOrgId: orgId,
            after: { cases: prepared.length, channel },
          },
          tx,
        );
        return tx.order.findUniqueOrThrow({
          where: { id: o.id },
          include: { cases: { select: { id: true }, orderBy: { createdAt: 'asc' } } },
        });
      });
    } catch (e) {
      if (key && e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
        return this.createOrder(userId, access, cases, opts);
      throw e;
    }
    return {
      orderId: order.id,
      cases: await Promise.all(order.cases.map((c) => this.detail(c.id, userId, access))),
    };
  }

  async createCase(
    userId: string,
    access: AccessContext,
    body: CreateCaseRequest,
    idempotencyKey?: string,
  ): Promise<CaseDetail> {
    const { organizationId: _ignored, ...input } = body;
    const r = await this.createOrder(userId, access, [input], { idempotencyKey });
    return r.cases[0]!;
  }

  // ── upload-first intake ──────────────────────────────────────────

  /** Hidden UNSPECIFIED case type for intake drafts: upserted on first use, disabled (never listed or priced). */
  private async unspecifiedCaseType() {
    const s = UNSPECIFIED_CASE_TYPE_SEED;
    return this.prisma.caseType.upsert({
      where: { code: s.code },
      update: {},
      create: {
        code: s.code,
        name: s.name,
        category: s.category,
        basis: s.basis,
        enabled: false,
        creditWeightCenti: s.creditWeightCenti,
        eligibleTierCodes: s.eligibleTierCodes,
        inputs: s.inputs as unknown as Prisma.InputJsonValue,
        minUnits: s.minUnits,
        maxUnits: s.maxUnits,
        requiresConsecutiveTeeth: s.requiresConsecutiveTeeth,
        skill: s.skill,
        aiExpectation: s.aiExpectation,
        sortOrder: s.sortOrder,
        icon: s.icon,
      },
    });
  }

  /**
   * Upload-first draft (founder, 2026-12): the files reach the server before the
   * doctor says what the case is. Case type UNSPECIFIED, default tier, no price;
   * PATCH /cases/:id sets the real case type later and submit refuses until then.
   */
  async createIntake(
    userId: string,
    access: AccessContext,
    body: CreateIntakeRequest,
    opts: { channel?: string; idempotencyKey?: string } = {},
  ): Promise<CaseDetail> {
    const orgId = access.orgId!;
    const key = opts.idempotencyKey ? `${userId}:intake:${opts.idempotencyKey}` : null;
    const prior = async () => {
      if (!key) return null;
      const o = await this.prisma.order.findUnique({
        where: { idempotencyKey: key },
        include: { cases: { select: { id: true }, orderBy: { createdAt: 'asc' }, take: 1 } },
      });
      return o?.cases[0] ? this.detail(o.cases[0].id, userId, access) : null;
    };
    const existing = await prior();
    if (existing) return existing;
    const ct = await this.unspecifiedCaseType();
    const tier =
      (await this.prisma.turnaroundTier.findFirst({
        where: { code: 'STANDARD', enabled: true },
      })) ??
      (await this.prisma.turnaroundTier.findFirst({
        where: { enabled: true },
        orderBy: { sortOrder: 'asc' },
      }));
    if (!tier) throw new AppError('INTERNAL', 'No turnaround tier — run the seed');
    const workflowId = await this.workflow.activeDefinitionId(ct.code);
    const channel = opts.channel ?? 'MOBILE';
    let caseId: string;
    try {
      caseId = await this.prisma.$transaction(async (tx) => {
        const o = await tx.order.create({
          data: {
            organizationId: orgId,
            channel,
            createdById: userId,
            createdByStaff: access.isStaff,
            idempotencyKey: key,
          },
        });
        const reference = await this.nextReference(tx);
        const c = await tx.case.create({
          data: {
            reference,
            orderId: o.id,
            organizationId: orgId,
            prescriberUserId: access.isStaff ? null : userId,
            ...this.sealedPatientRef(body.patientReference),
            intakeNote: body.intakeNote?.trim() || null,
            caseTypeId: ct.id,
            rx: this.crypto.sealRx({}) as Prisma.InputJsonValue,
            tierId: tier.id,
            workflowDefinitionId: workflowId,
            intakeChannel: channel,
            createdById: userId,
          },
        });
        await tx.caseStatusEvent.create({
          data: {
            caseId: c.id,
            fromStatus: null,
            toStatus: c.status,
            actorId: userId,
            requestId: currentContext()?.requestId ?? null,
          },
        });
        await this.audit.record(
          {
            action: 'case.created',
            entityType: 'Case',
            entityId: c.id,
            actorUserId: userId,
            onBehalfOfOrgId: orgId,
            after: { reference, caseTypeCode: ct.code, tierCode: tier.code, intake: true },
          },
          tx,
        );
        return c.id;
      });
    } catch (e) {
      if (key && e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        const again = await prior();
        if (again) return again;
      }
      throw e;
    }
    return this.detail(caseId, userId, access);
  }

  async updateDraft(
    userId: string,
    caseId: string,
    access: AccessContext,
    body: UpdateCaseRequest,
  ): Promise<CaseDetail> {
    const c = await this.load(caseId);
    if (c.status !== 'DRAFT')
      throw new AppError('PRECONDITION_FAILED', 'Only drafts can be edited');
    const intakeNote = body.intakeNote === undefined ? undefined : body.intakeNote.trim() || null;
    // Intake draft without a case type yet: only the intake fields can change (nothing to price).
    if (c.caseType.code === UNSPECIFIED_CASE_TYPE && !body.caseTypeCode) {
      await this.prisma.case.update({
        where: { id: caseId },
        data: {
          ...(intakeNote !== undefined ? { intakeNote } : {}),
          ...(body.patientReference !== undefined
            ? this.sealedPatientRef(body.patientReference)
            : {}),
          ...(body.endClientName !== undefined ? { endClientName: body.endClientName } : {}),
        },
      });
      return this.detail(caseId, userId, access);
    }
    // Changing the case type without a tier: keep the tier if the new type offers it.
    let tierCode = body.tierCode ?? c.tier.code;
    if (body.caseTypeCode && !body.tierCode) {
      const next = await this.pricing.caseType(body.caseTypeCode);
      if (!next.eligibleTierCodes.includes(tierCode))
        tierCode = next.eligibleTierCodes[0] ?? tierCode;
    }
    const merged = {
      caseTypeCode: body.caseTypeCode ?? c.caseType.code,
      tierCode,
      teeth: body.teeth ?? c.teeth.map((t) => ({ fdi: t.fdi, role: 'PREP' })),
      rx: body.rx ?? this.crypto.openRx((c.rx ?? {}) as Record<string, unknown>),
      patientReference:
        body.patientReference ??
        this.crypto.decryptOpt(c.patientReference, PATIENT_REF_FIELD) ??
        undefined,
      prescriberUserId: body.prescriberUserId ?? c.prescriberUserId ?? undefined,
      endClientName: body.endClientName ?? c.endClientName ?? undefined,
    };
    const p = await this.prepare(c.organizationId, merged);
    await this.prisma.$transaction(async (tx) => {
      if (body.teeth) {
        await tx.caseTooth.deleteMany({ where: { caseId } });
        await tx.caseTooth.createMany({
          data: body.teeth.map((t) => ({ caseId, fdi: t.fdi, role: t.role })),
        });
      }
      await tx.case.update({
        where: { id: caseId },
        data: {
          caseTypeId: p.ct.id,
          // The case type's own workflow (an intake draft started on the generic one).
          workflowDefinitionId: p.workflowId,
          ...(intakeNote !== undefined ? { intakeNote } : {}),
          tierId: p.tier.id,
          rxFormVersionId: p.rx?.id ?? null,
          rx: this.crypto.sealRx(merged.rx) as Prisma.InputJsonValue,
          ...this.sealedPatientRef(merged.patientReference),
          prescriberUserId: merged.prescriberUserId ?? null,
          endClientName: merged.endClientName ?? null,
          priceSnapshot: p.q.snapshot as unknown as Prisma.InputJsonValue,
          amountMinor: p.q.snapshot.totalMinor,
          currency: p.q.snapshot.currency,
          creditsCenti: p.q.creditsCenti,
        },
      });
      await this.audit.record(
        {
          action: 'case.updated',
          entityType: 'Case',
          entityId: caseId,
          actorUserId: userId,
          onBehalfOfOrgId: c.organizationId,
          before: {
            caseTypeCode: c.caseType.code,
            tierCode: c.tier.code,
            teeth: c.teeth.map((t) => t.fdi),
          },
          after: {
            caseTypeCode: p.ct.code,
            tierCode: p.tier.code,
            teeth: merged.teeth.map((t) => t.fdi),
          },
        },
        tx,
      );
    });
    return this.detail(caseId, userId, access);
  }

  async deleteDraft(userId: string, caseId: string): Promise<void> {
    const c = await this.prisma.case.findUniqueOrThrow({
      where: { id: caseId },
      include: { files: true },
    });
    if (c.status !== 'DRAFT')
      throw new AppError(
        'PRECONDITION_FAILED',
        'Only drafts can be deleted — cancel the case instead',
      );
    await this.prisma.$transaction(async (tx) => {
      await this.audit.record(
        {
          action: 'case.draft.deleted',
          entityType: 'Case',
          entityId: caseId,
          actorUserId: userId,
          onBehalfOfOrgId: c.organizationId,
          before: { reference: c.reference },
        },
        tx,
      );
      await tx.case.delete({ where: { id: caseId } });
      const order = await tx.order.findUnique({
        where: { id: c.orderId },
        include: { _count: { select: { cases: true } } },
      });
      if (order && order._count.cases === 0) await tx.order.delete({ where: { id: order.id } });
    });
    for (const f of c.files) await this.storage.delete(f.storageKey).catch(() => undefined);
  }

  // ── read ─────────────────────────────────────────────────────────

  async list(access: AccessContext, q: CaseListQuery): Promise<Paginated<CaseSummary>> {
    const where: Prisma.CaseWhereInput = {
      organizationId: access.orgId!,
      ...(q.status
        ? {
            status: {
              in: q.status
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
            },
          }
        : {}),
      ...(q.caseTypeCode ? { caseType: { code: q.caseTypeCode } } : {}),
      ...(q.tierCode ? { tier: { code: q.tierCode } } : {}),
      ...(q.q
        ? {
            OR: [
              { reference: { contains: q.q, mode: 'insensitive' } },
              ...(!access.isStaff
                ? [
                    // Encrypted column: exact match via the blind index (+ legacy plaintext rows).
                    { patientReferenceHash: this.crypto.blindIndex(q.q, PATIENT_REF_FIELD) },
                    { patientReference: { equals: q.q, mode: 'insensitive' as const } },
                  ]
                : []),
            ],
          }
        : {}),
    };
    let cursorWhere: Prisma.CaseWhereInput = {};
    if (q.cursor) {
      const cur = await this.prisma.case.findFirst({
        where: { id: q.cursor, organizationId: access.orgId! },
        select: { id: true, createdAt: true },
      });
      if (!cur) throw new AppError('BAD_REQUEST', 'Invalid cursor');
      cursorWhere = {
        OR: [
          { createdAt: { lt: cur.createdAt } },
          { createdAt: cur.createdAt, id: { lt: cur.id } },
        ],
      };
    }
    const [rows, total] = await Promise.all([
      this.prisma.case.findMany({
        where: { ...where, ...cursorWhere },
        include: caseInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: q.limit + 1,
      }),
      this.prisma.case.count({ where }),
    ]);
    const hasMore = rows.length > q.limit;
    const page = hasMore ? rows.slice(0, q.limit) : rows;
    return {
      items: await Promise.all(page.map((c) => this.summary(c, access))),
      nextCursor: hasMore ? page[page.length - 1]!.id : null,
      total,
    };
  }

  async detail(caseId: string, userId: string, access: AccessContext): Promise<CaseDetail> {
    const c = await this.load(caseId);
    const [files, events, versions, audit] = await Promise.all([
      this.prisma.caseFile.findMany({
        where: { caseId, deletedAt: null, uploadStatus: { not: 'ABORTED' } },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.caseStatusEvent.findMany({ where: { caseId }, orderBy: { createdAt: 'asc' } }),
      this.prisma.designVersion.findMany({
        where: { caseId },
        orderBy: { number: 'asc' },
        include: { previews: { select: { id: true } } },
      }),
      this.prisma.auditLog.findMany({
        where: { entityId: caseId, entityType: 'Case', action: { notIn: ['case.status.changed'] } },
        orderBy: { createdAt: 'asc' },
        take: 200,
      }),
    ]);
    const fileAudit = await this.prisma.auditLog.findMany({
      where: { entityType: 'CaseFile', entityId: { in: files.map((f) => f.id) } },
      orderBy: { createdAt: 'asc' },
      take: 200,
    });
    const wf = await this.workflow.definition(c.workflowDefinitionId);
    const labelOf = (code: string) => {
      const s = wf.statuses.find((x) => x.code === code);
      return (!access.isStaff ? s?.customerLabel : undefined) ?? s?.label ?? code;
    };
    const actorIds = [
      ...new Set(
        [...audit, ...fileAudit].map((a) => a.actorUserId).filter((x): x is string => Boolean(x)),
      ),
    ];
    const names = new Map(
      (
        await this.prisma.user.findMany({
          where: { id: { in: actorIds } },
          select: { id: true, name: true },
        })
      ).map((u) => [u.id, u.name]),
    );
    const visibleFiles = files.filter(
      (f) =>
        f.kind !== 'PREVIEW_MESH' &&
        f.kind !== 'PREVIEW_GLB' &&
        // Phase 4: AI prep copies are designer working files.
        (access.isStaff || f.kind !== 'AI_PREP_SCAN'),
    );
    const designerNotes = await this.notes(c, access);
    const debit = await this.prisma.creditLedger.findUnique({
      where: { idempotencyKey: `case:${c.id}:debit` },
      select: { id: true },
    });
    const coveredByCredits = c.approvedAt ? Boolean(debit) && (c.amountMinor ?? 0) === 0 : null;
    return {
      ...(await this.summary(c, access)),
      intakeNote: c.intakeNote ?? null,
      rx: this.crypto.openRx((c.rx ?? {}) as Record<string, unknown>),
      rxFormVersionId: c.rxFormVersionId,
      files: visibleFiles.map((f) => fileDto(f, c.status)),
      timeline: events.map((e) => ({
        fromStatus: e.fromStatus,
        toStatus: e.toStatus,
        label: labelOf(e.toStatus),
        at: e.createdAt.toISOString(),
        reasonCode: e.reasonCode,
        note: e.note,
        actorType: e.actorType,
      })),
      activity: [...audit, ...fileAudit]
        // Clinics see their own steps only: QC, internal notes and chat moderation stay staff-side.
        .filter((a) => access.isStaff || isCustomerActivity(a.action))
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
        .map((a) => ({
          action: a.action,
          at: a.createdAt.toISOString(),
          actorName: a.actorUserId ? (names.get(a.actorUserId) ?? null) : null,
          summary: a.action.replace(/^case\.|^file\./, '').replace(/[._]/g, ' '),
        })),
      designVersions: versions.map((v) => ({
        id: v.id,
        number: v.number,
        status: v.status,
        submittedAt: v.submittedAt?.toISOString() ?? null,
        previewReady: ['PREVIEW_READY', 'APPROVED', 'SUPERSEDED'].includes(v.status),
      })),
      allowedActions: await this.allowedActions(c, userId, access),
      priceSnapshot: seesPrices(access)
        ? ((c.priceSnapshot ?? null) as Record<string, unknown> | null)
        : null,
      creditsCenti: seesPrices(access) ? c.creditsCenti : null,
      approvedVersionId: c.approvedVersionId,
      submittedAt: c.submittedAt?.toISOString() ?? null,
      approvedAt: c.approvedAt?.toISOString() ?? null,
      paidAt: c.paidAt?.toISOString() ?? null,
      releasedAt: c.releasedAt?.toISOString() ?? null,
      filesReleased: RELEASED.includes(c.status),
      designerNotes,
      coveredByCredits,
      openPayment: seesPrices(access) ? await this.openPayment(c.id) : null,
    };
  }

  /** The newest unfinished payment allocated to this case (null when none). */
  async openPayment(caseId: string): Promise<OpenPayment | null> {
    const p = await this.prisma.payment.findFirst({
      where: {
        status: { in: ['CREATED', 'PENDING', 'VERIFYING'] },
        allocations: { some: { caseId } },
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true, provider: true, status: true, amountMinor: true, currency: true },
    });
    return p ? { ...p, status: p.status as OpenPayment['status'] } : null;
  }

  /** Customer-visible notes (+ INTERNAL ones for staff) and designers' version notes. */
  private async notes(c: Case, access: AccessContext): Promise<CaseNoteDto[]> {
    const internal = access.isStaff;
    const [comments, versions] = await Promise.all([
      this.prisma.comment.findMany({
        where: {
          caseId: c.id,
          revisionId: null,
          anchor: { equals: Prisma.AnyNull },
          ...(internal ? {} : { visibility: 'CUSTOMER' }),
        },
        orderBy: { createdAt: 'asc' },
        take: 500,
      }),
      this.prisma.designVersion.findMany({
        where: { caseId: c.id, notes: { not: null } },
        orderBy: { number: 'asc' },
        select: { id: true, notes: true, designerId: true, submittedAt: true, createdAt: true },
      }),
    ]);
    const ids = [
      ...new Set([...comments.map((x) => x.authorId), ...versions.map((v) => v.designerId)]),
    ];
    const users = await this.prisma.user.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        name: true,
        memberships: {
          where: { organizationId: c.organizationId, status: 'ACTIVE' },
          select: { id: true },
        },
      },
    });
    const byId = new Map(users.map((u) => [u.id, u]));
    const out: CaseNoteDto[] = [
      ...comments.map((x): CaseNoteDto => ({
        id: x.id,
        body: x.body,
        visibility: x.visibility === 'INTERNAL' ? 'INTERNAL' : 'CUSTOMER',
        authorName: byId.get(x.authorId)?.name ?? null,
        fromCustomer: (byId.get(x.authorId)?.memberships.length ?? 0) > 0,
        designVersionId: x.designVersionId,
        source: 'NOTE',
        createdAt: x.createdAt.toISOString(),
      })),
      ...versions.map((v): CaseNoteDto => ({
        id: `version:${v.id}`,
        body: v.notes!,
        visibility: 'CUSTOMER',
        // designers are anonymous to customers (no names of staff)
        authorName: internal ? (byId.get(v.designerId)?.name ?? null) : 'Design team',
        fromCustomer: false,
        designVersionId: v.id,
        source: 'VERSION_NOTE',
        createdAt: (v.submittedAt ?? v.createdAt).toISOString(),
      })),
    ];
    if (!internal)
      for (const n of out) if (!n.fromCustomer && n.source === 'NOTE') n.authorName = 'Design team';
    // Mobile shorthand fields (author/at) mirror authorName/createdAt.
    for (const n of out)
      Object.assign(n, { author: n.authorName ?? 'DentaCarve team', at: n.createdAt });
    return out.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  /** POST /cases/:id/notes — INTERNAL needs staff + case.note.internal. */
  async addNote(
    userId: string,
    caseId: string,
    access: AccessContext,
    body: CreateCaseNoteRequest,
  ): Promise<CaseNoteDto[]> {
    const c = await this.load(caseId);
    if (
      body.visibility === 'INTERNAL' &&
      !(access.isStaff && access.permissions.has('case.note.internal'))
    )
      throw new AppError('FORBIDDEN', 'Only the design team can write internal notes');
    if (body.designVersionId) {
      const v = await this.prisma.designVersion.findFirst({
        where: { id: body.designVersionId, caseId },
      });
      if (!v) throw new AppError('NOT_FOUND', 'Design version not found');
    }
    const note = await this.prisma.comment.create({
      data: {
        caseId,
        authorId: userId,
        body: body.body,
        visibility: body.visibility,
        designVersionId: body.designVersionId ?? null,
      },
    });
    await this.audit.record({
      action: body.visibility === 'INTERNAL' ? 'case.note.internal' : 'case.note.added',
      entityType: 'Case',
      entityId: caseId,
      actorUserId: userId,
      onBehalfOfOrgId: c.organizationId,
      after: { noteId: note.id, visibility: body.visibility, length: body.body.length },
    });
    return this.notes(c, access);
  }

  private async allowedActions(c: Case, userId: string, access: AccessContext): Promise<string[]> {
    const p = access.permissions;
    const targets = await this.workflow.targets(c, actorOf(userId, access));
    const out = new Set<string>();
    if (c.status === 'DRAFT' && p.has('case.update')) out.add('edit');
    if (INPUT_EDITABLE.includes(c.status) && p.has('file.upload')) out.add('upload');
    if (targets.includes('SUBMITTED')) out.add('submit');
    if (targets.includes('CANCELLED')) out.add('cancel');
    if (targets.includes('APPROVED')) out.add('approve');
    if (targets.includes('REVISION_REQUESTED')) out.add('request_changes');
    if (c.status === 'AWAITING_PAYMENT' && p.has('payment.pay')) out.add('pay');
    if (RELEASED.includes(c.status) && p.has('file.download.output')) out.add('download');
    if (
      c.status === 'ON_HOLD' &&
      targets.includes(c.assignedDesignerId ? 'IN_DESIGN' : 'VALIDATING')
    )
      out.add('resubmit');
    const customerTargets = new Set(['SUBMITTED', 'CANCELLED', 'APPROVED', 'REVISION_REQUESTED']);
    if (access.isStaff) for (const t of targets) if (!customerTargets.has(t)) out.add(`to:${t}`);
    return [...out];
  }

  // ── customer actions ─────────────────────────────────────────────

  async submit(
    userId: string,
    caseId: string,
    access: AccessContext,
    body: SubmitCaseRequest,
  ): Promise<CaseDetail> {
    const c = await this.load(caseId);
    if (c.status !== 'DRAFT')
      throw new AppError('PRECONDITION_FAILED', `Case is already ${c.status}`);
    if (c.caseType.code === UNSPECIFIED_CASE_TYPE)
      throw new AppError('PRECONDITION_FAILED', 'Choose what we are designing before you submit', {
        missing: 'caseTypeCode',
      });
    const missing = await this.workflow.missingInputs(caseId);
    if (missing.length)
      throw new AppError(
        'UNPROCESSABLE',
        `Upload the required files first: ${missing.join(', ')}`,
        { missingSlots: missing },
      );
    await this.checkRx(
      c.rxFormVersionId,
      this.crypto.openRx((c.rx ?? {}) as Record<string, unknown>),
      true,
    );
    const pending = await this.prisma.caseFile.count({
      where: { caseId, deletedAt: null, uploadStatus: 'PENDING' },
    });
    if (pending) throw new AppError('UNPROCESSABLE', 'Some uploads have not finished yet');
    await this.scanAnalysis.assertSubmittable(caseId);
    // BR-41: price the case NOW with the same engine; refuse if it differs from what the customer saw.
    const q = await this.pricing.snapshot({
      organizationId: c.organizationId,
      caseTypeCode: c.caseType.code,
      tierCode: c.tier.code,
      teeth: c.teeth.map((t) => t.fdi),
    });
    if (q.snapshot.totalMinor !== body.expectedTotalMinor)
      throw new AppError(
        'PRECONDITION_FAILED',
        'The price changed — review the new quote and submit again',
        {
          expectedTotalMinor: body.expectedTotalMinor,
          totalMinor: q.snapshot.totalMinor,
          currency: q.snapshot.currency,
        },
      );
    for (const pv of body.acceptedPolicyVersions) {
      const doc = await this.prisma.policyDocument.findFirst({
        where: { code: pv.code, version: pv.version, publishedAt: { not: null } },
      });
      if (doc)
        await this.prisma.policyAcceptance
          .create({ data: { userId, policyDocumentId: doc.id, ip: currentContext()?.ip ?? null } })
          .catch(() => undefined);
    }
    const now = new Date();
    await this.workflow.transition(caseId, 'SUBMITTED', actorOf(userId, access), {
      expectFrom: 'DRAFT',
      patch: {
        priceSnapshot: q.snapshot as unknown as Prisma.InputJsonValue,
        amountMinor: q.snapshot.totalMinor,
        currency: q.snapshot.currency,
        creditsCenti: q.creditsCenti,
        submittedAt: now,
        slaDueAt: new Date(now.getTime() + q.tier.durationMinutes * 60_000),
      },
    });
    await this.workflow.autoAdvance(caseId);
    const earlier = await this.prisma.case.count({
      where: { organizationId: c.organizationId, submittedAt: { not: null }, id: { not: caseId } },
    });
    await this.analytics.emit(
      'order_submitted',
      {
        case_id: caseId,
        case_type: c.caseType.code,
        tier: c.tier.code,
        teeth: c.teeth.length,
        first_order: earlier === 0,
        value_minor: q.snapshot.totalMinor,
        currency: q.snapshot.currency,
      },
      { userId, orgId: c.organizationId, key: caseId },
    );
    await this.aiDrafts
      .afterSubmit(caseId, c.caseType.code)
      .catch((e: unknown) =>
        logger().event(
          'warn',
          'ai draft enqueue failed',
          { caseId, error: (e as Error).message },
          'Cases',
        ),
      );
    return this.detail(caseId, userId, access);
  }

  async cancel(
    userId: string,
    caseId: string,
    access: AccessContext,
    reason?: string,
  ): Promise<CaseDetail> {
    await this.workflow.transition(caseId, 'CANCELLED', actorOf(userId, access), {
      reasonCode: 'CUSTOMER_REQUEST',
      note: reason,
    });
    return this.detail(caseId, userId, access);
  }

  /** Customer resolves an ON_HOLD case (after uploading the missing files). */
  async resubmit(userId: string, caseId: string, access: AccessContext): Promise<CaseDetail> {
    const c = await this.prisma.case.findUniqueOrThrow({ where: { id: caseId } });
    // A designer's question (hold from design): the answer goes straight back to
    // the same designer. A hold at intake goes through the checks again.
    if (c.assignedDesignerId) {
      await this.workflow.transition(caseId, 'IN_DESIGN', actorOf(userId, access), {
        expectFrom: 'ON_HOLD',
        reasonCode: 'CLARIFICATION_ANSWERED',
      });
      return this.detail(caseId, userId, access);
    }
    await this.workflow.transition(caseId, 'VALIDATING', actorOf(userId, access), {
      expectFrom: 'ON_HOLD',
    });
    await this.workflow.autoAdvance(caseId);
    return this.detail(caseId, userId, access);
  }

  private async reviewableVersion(caseId: string, versionId: string) {
    const latest = await this.prisma.designVersion.findFirst({
      where: { caseId },
      orderBy: { number: 'desc' },
    });
    if (!latest || latest.id !== versionId)
      throw new AppError('PRECONDITION_FAILED', 'Only the latest design version can be reviewed');
    if (latest.status !== 'PREVIEW_READY')
      throw new AppError('PRECONDITION_FAILED', 'This version is not ready for review');
    return latest;
  }

  async approve(
    userId: string,
    caseId: string,
    access: AccessContext,
    body: ApproveRequest,
  ): Promise<CaseDetail> {
    const v = await this.reviewableVersion(caseId, body.designVersionId);
    const ctx = currentContext();
    const row = await this.load(caseId);
    await this.prisma.$transaction(async (tx) => {
      await this.workflow.transition(caseId, 'APPROVED', actorOf(userId, access), {
        expectFrom: 'PREVIEW_READY',
        patch: { approvedVersionId: v.id },
        tx,
      });
      // Credits are consumed at approval (BR: entitlement); what's left is charged per case.
      await this.credits.consumeForCase(
        tx,
        {
          id: row.id,
          reference: row.reference,
          organizationId: row.organizationId,
          amountMinor: row.amountMinor,
          creditsCenti: row.creditsCenti,
          caseTypeCode: row.caseType.code,
          tierCode: row.tier.code,
        },
        userId,
      );
      await tx.approval.create({
        data: {
          caseId,
          designVersionId: v.id,
          approverId: userId,
          ip: ctx?.ip ?? null,
          device: ctx?.userAgent?.slice(0, 200) ?? null,
        },
      });
      await tx.designVersion.update({ where: { id: v.id }, data: { status: 'APPROVED' } });
      await this.audit.record(
        {
          action: 'case.approved',
          entityType: 'Case',
          entityId: caseId,
          actorUserId: userId,
          after: { designVersionId: v.id, number: v.number },
        },
        tx,
      );
    });
    const c = await this.prisma.case.findUniqueOrThrow({ where: { id: caseId } });
    await this.analytics.emit(
      'design_approved',
      {
        case_id: caseId,
        version: v.number,
        revisions: await this.prisma.revision.count({ where: { caseId } }),
      },
      { userId, orgId: row.organizationId, key: caseId },
    );
    await this.workflow.afterChange(c);
    await this.workflow.autoAdvance(caseId);
    return this.detail(caseId, userId, access);
  }

  async requestChanges(
    userId: string,
    caseId: string,
    access: AccessContext,
    body: RequestChangesRequest,
  ): Promise<CaseDetail> {
    const v = await this.reviewableVersion(caseId, body.designVersionId);
    const revs = await this.prisma.revision.count({ where: { caseId } });
    // Review loop: images / files / voice notes uploaded for this change request.
    const attachments = await resolveReviewAttachments(
      this.prisma,
      caseId,
      userId,
      body.attachmentFileIds ?? [],
    );
    await this.prisma.$transaction(async (tx) => {
      await this.workflow.transition(caseId, 'REVISION_REQUESTED', actorOf(userId, access), {
        expectFrom: 'PREVIEW_READY',
        note: body.comment.slice(0, 500),
        tx,
      });
      const r = await tx.revision.create({
        data: {
          caseId,
          designVersionId: v.id,
          requestedById: userId,
          categories: body.categories,
          comment: body.comment,
        },
      });
      await tx.comment.create({
        data: {
          caseId,
          designVersionId: v.id,
          revisionId: r.id,
          authorId: userId,
          body: body.comment,
          ...(attachments.length
            ? { attachments: attachments as unknown as Prisma.InputJsonValue }
            : {}),
        },
      });
      for (const pin of body.pins)
        await tx.comment.create({
          data: {
            caseId,
            designVersionId: v.id,
            revisionId: r.id,
            authorId: userId,
            body: pin.comment || '(pin)',
            anchor: pin.anchor as unknown as Prisma.InputJsonValue,
          },
        });
      await tx.designVersion.update({ where: { id: v.id }, data: { status: 'SUPERSEDED' } });
      await this.audit.record(
        {
          action: 'case.changes_requested',
          entityType: 'Case',
          entityId: caseId,
          actorUserId: userId,
          after: { designVersionId: v.id, revisionNumber: revs + 1, pins: body.pins.length },
        },
        tx,
      );
    });
    await this.analytics.emit(
      'changes_requested',
      {
        case_id: caseId,
        version: v.number,
        categories: body.categories.length,
        pins: body.pins.length,
      },
      { userId, key: `${caseId}:${v.id}` },
    );
    const c = await this.prisma.case.findUniqueOrThrow({ where: { id: caseId } });
    await this.workflow.afterChange(c);
    return this.detail(caseId, userId, access);
  }

  // ── staff ────────────────────────────────────────────────────────

  async staffTransition(
    userId: string,
    caseId: string,
    access: AccessContext,
    body: { to: string; reasonCode?: string; note?: string; assigneeUserId?: string },
  ): Promise<CaseDetail> {
    const customerOnly = ['SUBMITTED', 'APPROVED', 'REVISION_REQUESTED'];
    if (customerOnly.includes(body.to))
      throw new AppError('BAD_REQUEST', 'Use the dedicated endpoint for this action');
    if (body.to === 'ASSIGNED') {
      const assignee = body.assigneeUserId ?? userId;
      const perms = await this.prisma.membership.findFirst({
        where: {
          userId: assignee,
          status: 'ACTIVE',
          organization: { isInternal: true },
          role: { permissions: { some: { permission: { code: 'case.design' } } } },
        },
      });
      if (!perms)
        throw new AppError('VALIDATION_FAILED', 'Assignee must be a designer', [
          { path: 'assigneeUserId', message: 'Not a designer' },
        ]);
      await this.prisma.$transaction(async (tx) => {
        await this.workflow.transition(caseId, 'ASSIGNED', actorOf(userId, access), {
          reasonCode: body.reasonCode,
          note: body.note,
          patch: { assignedDesignerId: assignee },
          tx,
        });
        await tx.assignment.updateMany({
          where: { caseId, role: 'DESIGNER', endedAt: null },
          data: { endedAt: new Date() },
        });
        await tx.assignment.create({
          data: {
            caseId,
            userId: assignee,
            role: 'DESIGNER',
            assignedById: userId,
            reason: body.reasonCode ?? null,
          },
        });
      });
      await this.workflow.afterChange(
        await this.prisma.case.findUniqueOrThrow({ where: { id: caseId } }),
      );
    } else {
      const c = await this.workflow.transition(caseId, body.to, actorOf(userId, access), {
        reasonCode: body.reasonCode,
        note: body.note,
      });
      if (body.to === 'PREVIEW_PROCESSING' || c.status === 'IN_QC') {
        const v = await this.prisma.designVersion.findFirst({
          where: { caseId },
          orderBy: { number: 'desc' },
        });
        if (v && body.to === 'PREVIEW_PROCESSING' && v.status === 'SUBMITTED')
          await this.prisma.designVersion.update({
            where: { id: v.id },
            data: { status: 'QC_PASSED' },
          });
      }
    }
    await this.workflow.autoAdvance(caseId);
    return this.detail(caseId, userId, access);
  }

  async createDesignVersion(
    userId: string,
    caseId: string,
    access: AccessContext,
    body: CreateDesignVersionRequest,
  ): Promise<DesignVersionDetail> {
    let c = await this.prisma.case.findUniqueOrThrow({ where: { id: caseId } });
    // The doctor asked for changes: the assigned designer's next draft picks the
    // case back up (REVISION_REQUESTED -> IN_DESIGN is a system step).
    if (c.status === 'REVISION_REQUESTED' && c.assignedDesignerId === userId)
      c = await this.workflow.transition(caseId, 'IN_DESIGN', SYSTEM, {
        reasonCode: 'REVISION_STARTED',
        expectFrom: 'REVISION_REQUESTED',
      });
    if (c.status !== 'IN_DESIGN')
      throw new AppError('PRECONDITION_FAILED', 'The case must be In design to submit a version');
    const files = await this.prisma.caseFile.findMany({
      where: { id: { in: body.outputFileIds }, caseId, deletedAt: null },
    });
    if (files.length !== new Set(body.outputFileIds).size)
      throw new AppError('VALIDATION_FAILED', 'Unknown output file', [
        { path: 'outputFileIds', message: 'Not on this case' },
      ]);
    for (const f of files) {
      // Review loop: DESIGN_HTML (exocad webview) rides along with the outputs.
      if (
        !f.kind.startsWith('OUTPUT_') &&
        f.kind !== 'CASE_SUMMARY_PDF' &&
        f.kind !== 'DESIGN_HTML'
      )
        throw new AppError('VALIDATION_FAILED', `${f.displayName} is not an output file`);
      if (f.uploadStatus !== 'UPLOADED')
        throw new AppError('UNPROCESSABLE', `${f.displayName} has not finished uploading`);
      if (f.designVersionId)
        throw new AppError('CONFLICT', `${f.displayName} already belongs to a version`);
    }
    const wf = await this.workflow.definition(c.workflowDefinitionId);
    const targets = await this.workflow.targets(c, actorOf(userId, access));
    const next = targets.includes('IN_QC')
      ? 'IN_QC'
      : targets.includes('PREVIEW_PROCESSING')
        ? 'PREVIEW_PROCESSING'
        : null;
    if (!next || !wf) throw new AppError('FORBIDDEN', 'You cannot submit a design for this case');
    const v = await this.prisma.$transaction(async (tx) => {
      const last = await tx.designVersion.findFirst({
        where: { caseId },
        orderBy: { number: 'desc' },
      });
      await tx.designVersion.updateMany({
        where: { caseId, status: { in: ['DRAFT', 'SUBMITTED', 'QC_PASSED', 'PREVIEW_READY'] } },
        data: { status: 'SUPERSEDED' },
      });
      const v = await tx.designVersion.create({
        data: {
          caseId,
          number: (last?.number ?? 0) + 1,
          designerId: userId,
          aiUsed: body.aiUsed,
          notes: body.notes ?? null,
          status: 'SUBMITTED',
          submittedAt: new Date(),
        },
      });
      await tx.caseFile.updateMany({
        where: { id: { in: body.outputFileIds } },
        data: { designVersionId: v.id },
      });
      await tx.revision.updateMany({
        where: { caseId, resolvedAt: null },
        data: { resolvedAt: new Date() },
      });
      await this.workflow.transition(caseId, next, actorOf(userId, access), {
        tx,
        expectFrom: 'IN_DESIGN',
      });
      await this.audit.record(
        {
          action: 'case.design_version.submitted',
          entityType: 'Case',
          entityId: caseId,
          actorUserId: userId,
          after: {
            versionId: v.id,
            number: v.number,
            files: body.outputFileIds.length,
            aiUsed: body.aiUsed,
          },
        },
        tx,
      );
      return v;
    });
    // Worker contract: preview.generate is enqueued for every uploaded version.
    await this.previews.enqueue(caseId, v.id);
    await this.workflow.autoAdvance(caseId);
    return this.designVersion(userId, caseId, v.id, access);
  }

  async designVersion(
    userId: string,
    caseId: string,
    versionId: string,
    access: AccessContext,
  ): Promise<DesignVersionDetail> {
    const c = await this.prisma.case.findUniqueOrThrow({ where: { id: caseId } });
    const v = await this.prisma.designVersion.findFirst({
      where: { id: versionId, caseId },
      include: {
        files: { where: { deletedAt: null }, orderBy: { createdAt: 'asc' } },
        comments: {
          where: access.isStaff ? {} : { visibility: 'CUSTOMER' },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    if (!v) throw new AppError('NOT_FOUND', 'Design version not found');
    const mesh = v.files.filter((f) => f.kind === 'PREVIEW_MESH').at(-1);
    let preview: DesignVersionDetail['preview'] = null;
    if (mesh) {
      const minutes = (await this.settings.get('files.rules')).signedUrlMinutes;
      const expiresAt = new Date(Date.now() + minutes * 60_000);
      preview = {
        fileId: mesh.id,
        url: await this.storage.presignGet({
          key: mesh.storageKey,
          expiresInSeconds: minutes * 60,
        }),
        expiresAt: expiresAt.toISOString(),
        format: /\.glb$/i.test(mesh.storageKey) ? 'glb' : 'stl',
        sizeBytes: Number(mesh.sizeBytes),
        watermarked: true,
      };
      await this.prisma.downloadEvent.create({
        data: { fileId: mesh.id, caseId, userId, ip: currentContext()?.ip ?? null },
      });
    }
    const authorIds = [...new Set(v.comments.map((x) => x.authorId))];
    const authors = await this.prisma.user.findMany({
      where: { id: { in: authorIds } },
      select: {
        id: true,
        name: true,
        memberships: {
          where: { organizationId: c.organizationId, status: 'ACTIVE' },
          select: { id: true },
        },
      },
    });
    const byId = new Map(authors.map((a) => [a.id, a]));
    const latest = await this.prisma.designVersion.findFirst({
      where: { caseId },
      orderBy: { number: 'desc' },
      select: { id: true },
    });
    const reviewable =
      c.status === 'PREVIEW_READY' && latest?.id === v.id && v.status === 'PREVIEW_READY';
    return {
      id: v.id,
      caseId,
      number: v.number,
      status: v.status,
      notes: v.notes,
      submittedAt: v.submittedAt?.toISOString() ?? null,
      preview,
      outputs: v.files
        .filter(
          (f) => f.kind !== 'PREVIEW_MESH' && f.kind !== 'PREVIEW_GLB' && f.kind !== 'DESIGN_HTML',
        )
        .map((f) => fileDto(f, c.status)),
      designHtml: (() => {
        const h = v.files
          .filter((f) => f.kind === 'DESIGN_HTML' && f.uploadStatus === 'UPLOADED')
          .at(-1);
        return h
          ? { fileId: h.id, displayName: h.displayName, sizeBytes: Number(h.sizeBytes) }
          : null;
      })(),
      comments: v.comments.map((x): CommentDto => ({
        id: x.id,
        body: x.body,
        anchor: (x.anchor ?? null) as CommentDto['anchor'],
        designVersionId: x.designVersionId,
        revisionId: x.revisionId,
        authorName: byId.get(x.authorId)?.name ?? null,
        fromCustomer: (byId.get(x.authorId)?.memberships.length ?? 0) > 0,
        createdAt: x.createdAt.toISOString(),
      })),
      canApprove: reviewable && access.permissions.has('case.approve'),
      canRequestChanges: reviewable && access.permissions.has('case.request_changes'),
    };
  }

  /** Final files with short-lived links — only after payment (BR-01, 402 otherwise). */
  async bundle(userId: string, caseId: string): Promise<CaseBundleResponse> {
    const c = await this.prisma.case.findUniqueOrThrow({ where: { id: caseId } });
    if (!RELEASED.includes(c.status) || !c.approvedVersionId)
      throw new AppError('PAYMENT_REQUIRED', 'Final files unlock after payment', {
        status: c.status,
        amountMinor: c.amountMinor,
        currency: c.currency,
      });
    const files = await this.prisma.caseFile.findMany({
      where: {
        caseId,
        designVersionId: c.approvedVersionId,
        deletedAt: null,
        uploadStatus: 'UPLOADED',
        kind: { notIn: ['PREVIEW_MESH', 'PREVIEW_GLB'] },
      },
      orderBy: { createdAt: 'asc' },
    });
    const minutes = (await this.settings.get('files.rules')).signedUrlMinutes;
    const expiresAt = new Date(Date.now() + minutes * 60_000).toISOString();
    const out: CaseBundleResponse['files'] = [];
    const ip = currentContext()?.ip ?? null;
    for (const f of files) {
      out.push({
        fileId: f.id,
        kind: f.kind as CaseBundleResponse['files'][number]['kind'],
        displayName: f.displayName,
        sizeBytes: Number(f.sizeBytes),
        url: await this.storage.presignGet({
          key: f.storageKey,
          expiresInSeconds: minutes * 60,
          downloadFileName: f.displayName,
        }),
        expiresAt,
      });
      await this.prisma.downloadEvent.create({ data: { fileId: f.id, caseId, userId, ip } });
    }
    await this.audit.record({
      action: 'case.bundle.downloaded',
      entityType: 'Case',
      entityId: caseId,
      actorUserId: userId,
      onBehalfOfOrgId: c.organizationId,
      after: { files: out.length },
    });
    await this.analytics.emit(
      'files_downloaded',
      { case_id: caseId, mode: 'bundle', files: out.length },
      { userId, orgId: c.organizationId, key: `${caseId}:${userId}` },
    );
    return { caseId, designVersionId: c.approvedVersionId, files: out };
  }
}
