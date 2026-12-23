/**
 * Designer earnings ledger (FR-078). One CASE row per case (idempotent), when
 * the design is approved by the customer (or passes QC — designers.earnings
 * .earnOn). Amount = case credits x rate per credit from the designer's rate
 * card (per case type, else default, else the global default). Adjustments
 * and reversals are extra rows; payouts mark rows PAID.
 */
import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { type Prisma } from '@prisma/client';
import {
  type DesignerEarningDto,
  type EarningAdjustmentRequest,
  type EarningsSummary,
  RateCardSchema,
} from '@dd/shared';
import { AppError } from '../../common/app-error';
import { PRISMA, type Db } from '../../db/prisma.module';
import { AuditService } from '../audit/audit.service';
import { WorkflowService } from '../cases/workflow.service';
import { SettingsService } from '../config-centre/settings.service';

@Injectable()
export class EarningsService implements OnModuleInit {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
    private readonly workflow: WorkflowService,
  ) {}

  onModuleInit(): void {
    this.workflow.onStatus('designers.earnings', async (c) => {
      if (c.status !== 'APPROVED' || !c.approvedVersionId) return;
      if ((await this.settings.get('designers.earnings')).earnOn !== 'APPROVED') return;
      await this.earn(c.id, c.approvedVersionId);
    });
  }

  async onQcPassed(caseId: string, versionId: string): Promise<void> {
    if ((await this.settings.get('designers.earnings')).earnOn === 'QC_PASSED')
      await this.earn(caseId, versionId);
  }

  /** Idempotent per case. */
  async earn(caseId: string, versionId: string): Promise<void> {
    const key = `earn:${caseId}`;
    if (await this.prisma.designerEarning.findUnique({ where: { idempotencyKey: key } })) return;
    const v = await this.prisma.designVersion.findUnique({ where: { id: versionId } });
    const c = await this.prisma.case.findUnique({
      where: { id: caseId },
      include: { caseType: true },
    });
    if (!v || !c) return;
    const cfg = await this.settings.get('designers.earnings');
    const profile = await this.prisma.designerProfile.findUnique({
      where: { userId: v.designerId },
    });
    const rate = profile?.rateCard ? RateCardSchema.safeParse(profile.rateCard) : null;
    const perCredit =
      (rate?.success
        ? (rate.data.byCaseType[c.caseType.code] ?? rate.data.defaultPerCreditMinor)
        : undefined) ??
      profile?.payoutRateMinor ??
      cfg.defaultPerCreditMinor;
    const credits = c.creditsCenti ?? c.caseType.creditWeightCenti;
    const amountMinor = Math.round((credits * perCredit) / 100);
    await this.prisma.designerEarning
      .create({
        data: {
          designerUserId: v.designerId,
          caseId,
          designVersionId: versionId,
          type: 'CASE',
          creditsCenti: credits,
          amountMinor,
          currency: profile?.payoutCurrency ?? cfg.currency,
          status: 'PENDING',
          idempotencyKey: key,
          note: `${c.reference} ${c.caseType.code} v${v.number}`,
        },
      })
      .catch((e: { code?: string }) => {
        if (e.code !== 'P2002') throw e; // concurrent duplicate -> fine
      });
  }

  private dto(
    e: Prisma.DesignerEarningGetPayload<object>,
    refs: Map<string, string>,
  ): DesignerEarningDto {
    return {
      id: e.id,
      designerUserId: e.designerUserId,
      caseId: e.caseId,
      caseReference: e.caseId ? (refs.get(e.caseId) ?? null) : null,
      type: e.type as DesignerEarningDto['type'],
      creditsCenti: e.creditsCenti,
      amountMinor: e.amountMinor,
      currency: e.currency,
      status: e.status as DesignerEarningDto['status'],
      note: e.note,
      createdAt: e.createdAt.toISOString(),
      paidAt: e.paidAt?.toISOString() ?? null,
    };
  }

  async list(q: {
    designerId?: string;
    status?: string;
    from?: Date;
    to?: Date;
    cursor?: string;
    limit: number;
  }): Promise<EarningsSummary> {
    const where: Prisma.DesignerEarningWhereInput = {
      ...(q.designerId ? { designerUserId: q.designerId } : {}),
      ...(q.status ? { status: q.status } : {}),
      ...(q.from || q.to
        ? { createdAt: { ...(q.from ? { gte: q.from } : {}), ...(q.to ? { lt: q.to } : {}) } }
        : {}),
    };
    const rows = await this.prisma.designerEarning.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: q.limit + 1,
      ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}),
    });
    const totals = await this.prisma.designerEarning.groupBy({
      by: ['currency', 'status'],
      where,
      _sum: { amountMinor: true },
    });
    const page = rows.slice(0, q.limit);
    const caseIds = page.map((r) => r.caseId).filter((x): x is string => !!x);
    const refs = new Map(
      (
        await this.prisma.case.findMany({
          where: { id: { in: caseIds } },
          select: { id: true, reference: true },
        })
      ).map((c) => [c.id, c.reference]),
    );
    return {
      items: page.map((r) => this.dto(r, refs)),
      nextCursor: rows.length > q.limit ? page[page.length - 1]!.id : null,
      totals: totals.map((t) => ({
        currency: t.currency,
        status: t.status,
        amountMinor: t._sum.amountMinor ?? 0,
      })),
    };
  }

  async adjust(actorId: string, body: EarningAdjustmentRequest): Promise<DesignerEarningDto> {
    const row = await this.prisma.designerEarning.create({
      data: {
        designerUserId: body.designerUserId,
        caseId: body.caseId ?? null,
        type: body.amountMinor < 0 ? 'REVERSAL' : 'ADJUSTMENT',
        amountMinor: body.amountMinor,
        currency: body.currency,
        status: 'APPROVED',
        note: body.note,
        createdById: actorId,
      },
    });
    await this.audit.record({
      action: 'designer.earning.adjusted',
      entityType: 'DesignerEarning',
      entityId: row.id,
      actorUserId: actorId,
      after: body,
      reason: body.note,
    });
    return this.dto(row, new Map());
  }

  async markPaid(actorId: string, ids: string[], note?: string): Promise<{ updated: number }> {
    const rows = await this.prisma.designerEarning.findMany({ where: { id: { in: ids } } });
    if (rows.some((r) => r.status === 'VOID'))
      throw new AppError('PRECONDITION_FAILED', 'Void rows cannot be paid');
    const r = await this.prisma.designerEarning.updateMany({
      where: { id: { in: ids }, status: { in: ['PENDING', 'APPROVED'] } },
      data: { status: 'PAID', paidAt: new Date() },
    });
    await this.audit.record({
      action: 'designer.earnings.paid',
      entityType: 'DesignerEarning',
      actorUserId: actorId,
      after: { ids, updated: r.count },
      reason: note ?? null,
    });
    return { updated: r.count };
  }
}
