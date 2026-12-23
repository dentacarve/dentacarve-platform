/**
 * Case status changes happen ONLY here, and only along transitions of the
 * case's WorkflowDefinition (FR-164). Every change writes a CaseStatusEvent
 * + AuditLog row, moves the SLA clock (pause/resume/stop) and notifies the
 * customer. System statuses (VALIDATING, PREVIEW_PROCESSING, AWAITING_PAYMENT,
 * FILES_RELEASED) are advanced automatically.
 */
import { Inject, Injectable } from '@nestjs/common';
import { type Case, type Prisma } from '@prisma/client';
import {
  availableTransitions,
  canTransition,
  InputSlotSchema,
  missingSlots,
  statusOf,
  type WorkflowDefinition,
  WorkflowDefinitionSchema,
  withCoreTransitions,
  type WorkflowStatus,
} from '@dd/shared';
import { z } from 'zod';
import { AppError } from '../../common/app-error';
import { logger } from '../../common/logger';
import { currentContext } from '../../common/request-context';
import { PRISMA, type Db } from '../../db/prisma.module';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { STATUS_EVENTS } from '../notifications/templates';
import { PreviewService } from './preview.service';

export interface Actor {
  userId: string | null;
  permissions: ReadonlySet<string> | readonly string[];
  system?: boolean;
}

export const SYSTEM: Actor = { userId: null, permissions: [], system: true };

/**
 * Post-commit status hook (credits refund on cancel, earnings on approval,
 * auto-assign, SLA wake-ups…). Registered by other modules at init so the
 * workflow stays free of their dependencies. A failing hook never breaks the
 * transition (logged).
 */
export type StatusHook = (c: Case, reasonCode?: string) => Promise<void>;

const STATUS_TIMESTAMPS: Record<string, keyof Case> = {
  APPROVED: 'approvedAt',
  PAID: 'paidAt',
  FILES_RELEASED: 'releasedAt',
  COMPLETED: 'completedAt',
  CANCELLED: 'cancelledAt',
};

@Injectable()
export class WorkflowService {
  private cache = new Map<string, WorkflowDefinition>();
  private readonly hooks: { name: string; fn: StatusHook }[] = [];

  onStatus(name: string, fn: StatusHook): void {
    this.hooks.push({ name, fn });
  }

  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly previews: PreviewService,
  ) {}

  async definition(id: string): Promise<WorkflowDefinition> {
    const hit = this.cache.get(id);
    if (hit) return hit;
    const row = await this.prisma.workflowDefinition.findUniqueOrThrow({ where: { id } });
    // Older published versions get the built-in clarification loop too.
    const wf = withCoreTransitions(WorkflowDefinitionSchema.parse(row.definition));
    this.cache.set(id, wf);
    return wf;
  }

  /** Latest active default workflow (new cases bind to it; existing cases keep theirs). */
  async activeDefinitionId(caseTypeCode: string): Promise<string> {
    const wf =
      (await this.prisma.workflowDefinition.findFirst({
        where: { active: true, caseTypeCode },
        orderBy: { version: 'desc' },
      })) ??
      (await this.prisma.workflowDefinition.findFirst({
        where: { active: true, caseTypeCode: null },
        orderBy: { version: 'desc' },
      }));
    if (!wf) throw new AppError('INTERNAL', 'No active workflow — run the seed');
    return wf.id;
  }

  async status(
    c: Pick<Case, 'workflowDefinitionId' | 'status'>,
  ): Promise<WorkflowStatus | undefined> {
    return statusOf(await this.definition(c.workflowDefinitionId), c.status);
  }

  /** Customer-facing label + category. */
  async label(
    c: Pick<Case, 'workflowDefinitionId' | 'status'>,
    forCustomer = true,
  ): Promise<{ label: string; category: string }> {
    const s = await this.status(c);
    return {
      label: (forCustomer ? s?.customerLabel : undefined) ?? s?.label ?? c.status,
      category: s?.category ?? 'production',
    };
  }

  /** Targets the actor may move the case to now (for allowedActions). */
  async targets(c: Pick<Case, 'workflowDefinitionId' | 'status'>, actor: Actor): Promise<string[]> {
    const wf = await this.definition(c.workflowDefinitionId);
    const perms = [...actor.permissions];
    return availableTransitions(wf, c.status)
      .filter((t) => (actor.system && t.system) || t.permissions.some((p) => perms.includes(p)))
      .map((t) => t.to);
  }

  /**
   * Move a case. Optimistic on the current status (concurrent transitions
   * can't both win). `patch` lets callers set related fields atomically.
   */
  async transition(
    caseId: string,
    to: string,
    actor: Actor,
    opts: {
      reasonCode?: string;
      note?: string;
      patch?: Prisma.CaseUncheckedUpdateInput;
      expectFrom?: string;
      tx?: Prisma.TransactionClient;
    } = {},
  ): Promise<Case> {
    const db = opts.tx ?? this.prisma;
    const c = await db.case.findUniqueOrThrow({ where: { id: caseId } });
    if (opts.expectFrom && c.status !== opts.expectFrom)
      throw new AppError('CONFLICT', `Case is ${c.status}, expected ${opts.expectFrom}`);
    const wf = await this.definition(c.workflowDefinitionId);
    const perms = [...actor.permissions];
    if (!canTransition(wf, c.status, to, { permissions: perms, system: actor.system }))
      throw new AppError('PRECONDITION_FAILED', `Cannot move this case from ${c.status} to ${to}`, {
        from: c.status,
        to,
        allowed: await this.targets(c, actor),
      });
    const t = availableTransitions(wf, c.status).find((x) => x.to === to)!;
    if (t.requiresReason && !opts.reasonCode)
      throw new AppError('VALIDATION_FAILED', 'A reason is required for this change', [
        { path: 'reasonCode', message: 'Required' },
      ]);

    const now = new Date();
    const fromS = statusOf(wf, c.status);
    const toS = statusOf(wf, to)!;
    const sla: Prisma.CaseUncheckedUpdateInput = {};
    if (toS.sla === 'PAUSED' && !c.slaPausedAt) sla.slaPausedAt = now;
    if (fromS?.sla === 'PAUSED' && toS.sla !== 'PAUSED' && c.slaPausedAt) {
      const paused = Math.round((now.getTime() - c.slaPausedAt.getTime()) / 1000);
      sla.slaPausedAt = null;
      sla.slaPausedSeconds = c.slaPausedSeconds + paused;
      if (c.slaDueAt) sla.slaDueAt = new Date(c.slaDueAt.getTime() + paused * 1000);
    }
    if (toS.sla === 'STOPPED' && !c.slaStoppedAt && c.slaDueAt) {
      sla.slaStoppedAt = now;
      sla.slaBreached = now > c.slaDueAt;
    }
    if ((toS.sla === 'RUNNING' || toS.sla === 'REVISION_RUNNING') && c.slaStoppedAt)
      sla.slaStoppedAt = null;
    const ts = STATUS_TIMESTAMPS[to];
    const run = async (tx: Prisma.TransactionClient) => {
      const r = await tx.case.updateMany({
        where: { id: caseId, status: c.status },
        data: { ...sla, ...(ts ? { [ts]: now } : {}), ...opts.patch, status: to },
      });
      if (r.count !== 1)
        throw new AppError('CONFLICT', 'The case changed meanwhile — reload and try again');
      await tx.caseStatusEvent.create({
        data: {
          caseId,
          fromStatus: c.status,
          toStatus: to,
          actorId: actor.userId,
          actorType: actor.system ? 'SYSTEM' : 'USER',
          reasonCode: opts.reasonCode ?? null,
          note: opts.note ?? null,
          requestId: currentContext()?.requestId ?? null,
        },
      });
      await this.audit.record(
        {
          action: 'case.status.changed',
          entityType: 'Case',
          entityId: caseId,
          actorUserId: actor.userId,
          actorType: actor.system ? 'SYSTEM' : 'USER',
          onBehalfOfOrgId: c.organizationId,
          before: { status: c.status },
          after: { status: to, reasonCode: opts.reasonCode ?? null },
          reason: opts.note ?? null,
        },
        tx,
      );
      return tx.case.findUniqueOrThrow({ where: { id: caseId } });
    };
    const updated = opts.tx ? await run(opts.tx) : await this.prisma.$transaction(run);
    if (!opts.tx) await this.afterChange(updated, opts.reasonCode);
    return updated;
  }

  /** Notifications after commit (never inside the transaction). */
  async afterChange(c: Case, reasonCode?: string): Promise<void> {
    await this.notifyCustomer(c, reasonCode);
    for (const h of this.hooks) {
      try {
        await h.fn(c, reasonCode);
      } catch (e) {
        logger().event(
          'error',
          'status hook failed',
          { hook: h.name, caseId: c.id, status: c.status, error: (e as Error).message },
          'Workflow',
        );
      }
    }
  }

  private async notifyCustomer(c: Case, reasonCode?: string): Promise<void> {
    let event = STATUS_EVENTS[c.status];
    if (!event) return;
    // A zero-amount PAID after approval means plan credits covered it: no "₹0.00 received".
    const coveredByCredits = c.status === 'PAID' && (c.amountMinor ?? 0) === 0;
    if (coveredByCredits) event = 'COVERED_BY_CREDITS';
    const recipients = [c.createdById, c.prescriberUserId].filter((x): x is string => Boolean(x));
    const caseType = await this.prisma.caseType.findUnique({
      where: { id: c.caseTypeId },
      select: { name: true },
    });
    const vars: Record<string, string> = {
      caseRef: c.reference,
      caseType: caseType?.name ?? 'design',
      reason: 'more information is needed',
      // Turned into the hold reason's name in each recipient's language (localizeVars).
      ...(reasonCode ? { reasonCode } : {}),
    };
    if (c.amountMinor !== null && c.currency)
      vars.amount = new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: c.currency,
      }).format(c.amountMinor / 100);
    if (coveredByCredits) {
      const centi = c.creditsCenti ?? 0;
      vars.credits = Number.isInteger(centi / 100) ? String(centi / 100) : (centi / 100).toFixed(2);
    }
    if (c.status === 'PREVIEW_READY') {
      const v = await this.prisma.designVersion.findFirst({
        where: { caseId: c.id },
        orderBy: { number: 'desc' },
      });
      vars.version = String(v?.number ?? 1);
    }
    await this.notifications.notifyUsers(recipients, event, vars, {
      organizationId: c.organizationId,
      caseId: c.id,
      data: { caseRef: c.reference },
    });
  }

  /** Required input slots without an uploaded file. */
  async missingInputs(caseId: string): Promise<string[]> {
    const c = await this.prisma.case.findUniqueOrThrow({
      where: { id: caseId },
      include: {
        caseType: { select: { inputs: true } },
        files: {
          where: { deletedAt: null, uploadStatus: 'UPLOADED' },
          select: { slot: true, kind: true },
        },
      },
    });
    const slots = z.array(InputSlotSchema).catch([]).parse(c.caseType.inputs);
    // Upload-first intake: a universal 'scan' / 'other' upload covers that family of slots.
    return missingSlots(slots, c.files);
  }

  /** Run automatic system transitions until the case rests in a human-owned status. */
  async autoAdvance(caseId: string): Promise<Case> {
    for (let guard = 0; guard < 8; guard++) {
      const c = await this.prisma.case.findUniqueOrThrow({ where: { id: caseId } });
      const next = await this.systemNext(c);
      if (!next) return c;
      try {
        await this.transition(caseId, next.to, SYSTEM, {
          reasonCode: next.reasonCode,
          note: next.note,
          expectFrom: c.status,
        });
      } catch (e) {
        logger().event(
          'warn',
          'auto-advance stopped',
          { caseId, from: c.status, to: next.to, error: (e as Error).message },
          'Workflow',
        );
        return c;
      }
    }
    return this.prisma.case.findUniqueOrThrow({ where: { id: caseId } });
  }

  private async systemNext(
    c: Case,
  ): Promise<{ to: string; reasonCode?: string; note?: string } | null> {
    const wf = await this.definition(c.workflowDefinitionId);
    const sys = availableTransitions(wf, c.status).filter((t) => t.system);
    const has = (to: string) => sys.some((t) => t.to === to);
    switch (c.status) {
      case 'SUBMITTED':
        return has('VALIDATING') ? { to: 'VALIDATING' } : null;
      case 'VALIDATING': {
        const missing = await this.missingInputs(c.id);
        if (missing.length && has('ON_HOLD'))
          return {
            to: 'ON_HOLD',
            reasonCode: 'MISSING_SCAN',
            note: `Missing: ${missing.join(', ')}`,
          };
        const ok = sys.find((t) => t.to === 'INTAKE_REVIEW' || t.to === 'READY_FOR_ASSIGNMENT');
        return ok ? { to: ok.to } : null;
      }
      case 'PREVIEW_PROCESSING': {
        const ok = await this.previews.generateForLatest(c.id);
        return ok && has('PREVIEW_READY') ? { to: 'PREVIEW_READY' } : null;
      }
      case 'APPROVED':
        if ((c.amountMinor ?? 0) === 0 && has('PAID'))
          return { to: 'PAID', note: 'Nothing to pay' };
        return has('AWAITING_PAYMENT')
          ? { to: 'AWAITING_PAYMENT' }
          : has('PAID')
            ? { to: 'PAID' }
            : null;
      case 'PAID':
        return has('FILES_RELEASED') ? { to: 'FILES_RELEASED' } : null;
      default:
        return null;
    }
  }
}
