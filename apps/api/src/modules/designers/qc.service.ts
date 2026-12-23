/**
 * Quality control (FR-080..FR-086): QC queue, claim, configurable checklist
 * per case type (CaseType.qcChecklist rows, default by category), PASS ->
 * preview processing, FAIL with reasons -> back to the designer (rework).
 */
import { Inject, Injectable } from '@nestjs/common';
import { type Prisma } from '@prisma/client';
import {
  defaultQcChecklist,
  type QcCaseView,
  type QcChecklistItem,
  QcChecklistSchema,
  type QcReviewDto,
  type QcReviewRequest,
} from '@dd/shared';
import { AppError } from '../../common/app-error';
import { PRISMA, type Db } from '../../db/prisma.module';
import { AuditService } from '../audit/audit.service';
import { WorkflowService } from '../cases/workflow.service';
import { NotificationsService } from '../notifications/notifications.service';
import { EarningsService } from './earnings.service';

type ReviewRow = Prisma.QcReviewGetPayload<{
  include: { designVersion: { select: { number: true } } };
}>;

@Injectable()
export class QcService {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    private readonly audit: AuditService,
    private readonly workflow: WorkflowService,
    private readonly notifications: NotificationsService,
    private readonly earnings: EarningsService,
  ) {}

  checklistOf(ct: { qcChecklist: unknown; category: string }): QcChecklistItem[] {
    const parsed = QcChecklistSchema.safeParse(ct.qcChecklist);
    return parsed.success && parsed.data.length ? parsed.data : defaultQcChecklist(ct.category);
  }

  private async dto(r: ReviewRow): Promise<QcReviewDto> {
    const u = await this.prisma.user.findUnique({
      where: { id: r.reviewerId },
      select: { name: true },
    });
    return {
      id: r.id,
      caseId: r.caseId,
      designVersionId: r.designVersionId,
      versionNumber: r.designVersion.number,
      reviewerId: r.reviewerId,
      reviewerName: u?.name ?? null,
      result: r.result as 'PASS' | 'FAIL',
      checklist: (r.checklist ?? {}) as Record<string, boolean>,
      reasonCodes: r.reasonCodes,
      notes: r.notes,
      createdAt: r.createdAt.toISOString(),
    };
  }

  async view(caseId: string): Promise<QcCaseView> {
    const c = await this.prisma.case.findUnique({
      where: { id: caseId },
      include: { caseType: true },
    });
    if (!c) throw new AppError('NOT_FOUND', 'Case not found');
    const v = await this.prisma.designVersion.findFirst({
      where: { caseId },
      orderBy: { number: 'desc' },
    });
    const reviews = await this.prisma.qcReview.findMany({
      where: { caseId },
      orderBy: { createdAt: 'asc' },
      include: { designVersion: { select: { number: true } } },
    });
    return {
      caseId,
      reference: c.reference,
      status: c.status,
      caseTypeCode: c.caseType.code,
      checklist: this.checklistOf(c.caseType),
      designVersionId: v?.id ?? null,
      versionNumber: v?.number ?? null,
      reviews: await Promise.all(reviews.map((r) => this.dto(r))),
    };
  }

  /** Reviewer takes a case from the QC queue (gives them access to it). */
  async claim(userId: string, caseId: string): Promise<QcCaseView> {
    const c = await this.prisma.case.findUnique({ where: { id: caseId } });
    if (!c) throw new AppError('NOT_FOUND', 'Case not found');
    if (c.status !== 'IN_QC')
      throw new AppError('PRECONDITION_FAILED', `Case is ${c.status}, not in QC`);
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`qc:${caseId}`}))`;
      const current = await tx.assignment.findFirst({
        where: { caseId, role: 'QC', endedAt: null },
      });
      if (current && current.userId !== userId)
        throw new AppError('CONFLICT', 'Another reviewer has this case');
      if (!current)
        await tx.assignment.create({
          data: {
            caseId,
            userId,
            role: 'QC',
            assignedById: userId,
            acceptedAt: new Date(),
            reason: 'CLAIM',
          },
        });
      await this.audit.record(
        {
          action: 'case.qc.claimed',
          entityType: 'Case',
          entityId: caseId,
          actorUserId: userId,
          onBehalfOfOrgId: c.organizationId,
        },
        tx,
      );
    });
    return this.view(caseId);
  }

  async review(
    userId: string,
    perms: Set<string>,
    caseId: string,
    body: Required<Pick<QcReviewRequest, 'designVersionId' | 'result'>> & {
      checklist: Record<string, boolean>;
      reasonCodes: string[];
      notes?: string;
    },
  ): Promise<QcCaseView> {
    const c = await this.prisma.case.findUnique({
      where: { id: caseId },
      include: { caseType: true },
    });
    if (!c) throw new AppError('NOT_FOUND', 'Case not found');
    if (c.status !== 'IN_QC')
      throw new AppError('PRECONDITION_FAILED', `Case is ${c.status}, not in QC`);
    const latest = await this.prisma.designVersion.findFirst({
      where: { caseId },
      orderBy: { number: 'desc' },
    });
    if (!latest || latest.id !== body.designVersionId || latest.status !== 'SUBMITTED')
      throw new AppError(
        'PRECONDITION_FAILED',
        'Only the latest submitted version can be reviewed',
      );
    if (latest.designerId === userId && !perms.has('case.view.all'))
      throw new AppError('FORBIDDEN', 'You cannot QC your own design');
    const rows = this.checklistOf(c.caseType);
    // A PASS must answer every required row; a FAIL can stop at the first failed row.
    const missing =
      body.result === 'PASS'
        ? rows.filter((r) => r.required && body.checklist[r.code] === undefined)
        : [];
    if (missing.length)
      throw new AppError(
        'VALIDATION_FAILED',
        `Answer every required checklist row (${missing.map((m) => m.code).join(', ')})`,
        missing.map((m) => ({ path: `checklist.${m.code}`, message: 'Required' })),
      );
    const failedRows = rows.filter((r) => body.checklist[r.code] === false);
    if (body.result === 'PASS' && failedRows.some((r) => r.required))
      throw new AppError(
        'VALIDATION_FAILED',
        'A required checklist row failed — the result must be FAIL',
      );
    const reasons = [
      ...new Set([
        ...body.reasonCodes,
        ...failedRows.map((r) => r.reasonCode).filter((x): x is string => !!x),
      ]),
    ];
    if (body.result === 'FAIL') {
      if (!reasons.length) throw new AppError('VALIDATION_FAILED', 'Give at least one reason');
      const known = await this.prisma.referenceListItem.findMany({
        where: { listCode: 'QC_FAIL_REASON', code: { in: reasons }, active: true },
        select: { code: true },
      });
      const unknown = reasons.filter((r) => !known.some((k) => k.code === r));
      if (unknown.length)
        throw new AppError('VALIDATION_FAILED', `Unknown QC reason: ${unknown.join(', ')}`, [
          { path: 'reasonCodes', message: 'Not in QC_FAIL_REASON' },
        ]);
    }
    const actor = { userId, permissions: perms };
    await this.prisma.$transaction(async (tx) => {
      const current = await tx.assignment.findFirst({
        where: { caseId, role: 'QC', endedAt: null },
      });
      if (current && current.userId !== userId && !perms.has('case.view.all'))
        throw new AppError('CONFLICT', 'Another reviewer has this case');
      if (!current)
        await tx.assignment.create({
          data: {
            caseId,
            userId,
            role: 'QC',
            assignedById: userId,
            acceptedAt: new Date(),
            reason: 'REVIEW',
          },
        });
      await tx.qcReview.create({
        data: {
          caseId,
          designVersionId: latest.id,
          reviewerId: userId,
          result: body.result,
          checklist: body.checklist,
          reasonCodes: body.result === 'FAIL' ? reasons : [],
          notes: body.notes ?? null,
        },
      });
      await tx.designVersion.update({
        where: { id: latest.id },
        data: {
          status: body.result === 'PASS' ? 'QC_PASSED' : 'QC_FAILED',
          checklist: body.checklist,
        },
      });
      if (body.notes)
        await tx.comment.create({
          data: {
            caseId,
            designVersionId: latest.id,
            authorId: userId,
            body: `QC ${body.result === 'PASS' ? 'passed' : 'failed'}: ${body.notes}`,
            visibility: 'INTERNAL',
          },
        });
      await this.workflow.transition(
        caseId,
        body.result === 'PASS' ? 'PREVIEW_PROCESSING' : 'IN_DESIGN',
        actor,
        {
          expectFrom: 'IN_QC',
          reasonCode: body.result === 'FAIL' ? reasons[0] : undefined,
          note: body.result === 'FAIL' ? `QC: ${reasons.join(', ')}` : 'QC passed',
          tx,
        },
      );
      await this.audit.record(
        {
          action: body.result === 'PASS' ? 'case.qc.passed' : 'case.qc.failed',
          entityType: 'Case',
          entityId: caseId,
          actorUserId: userId,
          onBehalfOfOrgId: c.organizationId,
          after: { designVersionId: latest.id, number: latest.number, reasons },
        },
        tx,
      );
    });
    const after = await this.prisma.case.findUniqueOrThrow({ where: { id: caseId } });
    await this.workflow.afterChange(after);
    if (body.result === 'FAIL') {
      await this.notifications.notifyUsers(
        [latest.designerId],
        'QC_FAILED',
        { caseRef: c.reference, reasons: reasons.join(', ') },
        { caseId, data: { caseRef: c.reference } },
      );
    } else {
      await this.earnings.onQcPassed(caseId, latest.id);
      await this.workflow.autoAdvance(caseId);
    }
    return this.view(caseId);
  }
}
