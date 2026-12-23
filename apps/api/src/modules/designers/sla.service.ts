/**
 * SLA breach detection (FR-061): an exact-time `sla.check` job is scheduled
 * for the at-risk moment and the due time whenever a case's clock runs
 * (QStash-style scheduler; in-process timer in dev), and the hourly cron
 * sweeps for anything missed. Breaches set Case.slaBreached, are audited and
 * notify the designer + operations.
 */
import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { type Case } from '@prisma/client';
import { statusOf } from '@dd/shared';
import { PRISMA, type Db } from '../../db/prisma.module';
import { JOB_QUEUE, type JobQueue } from '../../infra/jobs/job-queue';
import { JobRunner } from '../../infra/jobs/job-runner';
import { SCHEDULER, type Scheduler } from '../../infra/scheduler/scheduler';
import { AuditService } from '../audit/audit.service';
import { WorkflowService } from '../cases/workflow.service';
import { SettingsService } from '../config-centre/settings.service';
import { CronService } from '../internal/cron.service';
import { NotificationsService } from '../notifications/notifications.service';
import { slaRisk } from './sla';

export const SLA_JOB = 'sla.check';

@Injectable()
export class SlaService implements OnModuleInit {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
    @Inject(SCHEDULER) private readonly scheduler: Scheduler,
    private readonly runner: JobRunner,
    private readonly cron: CronService,
    private readonly workflow: WorkflowService,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  onModuleInit(): void {
    this.runner.register<{ caseId: string; kind: 'AT_RISK' | 'DUE' }>(SLA_JOB, (p) =>
      this.check(p.caseId, p.kind),
    );
    this.cron.register('sla.scan', async () => ({ breached: await this.scan() }));
    this.workflow.onStatus('sla.schedule', (c) => this.schedule(c));
  }

  /** Schedule at-risk + due wake-ups for a running clock (dedupe per due time). */
  async schedule(c: Case): Promise<void> {
    if (!c.slaDueAt || c.slaPausedAt || c.slaStoppedAt || c.slaBreached) return;
    const wf = await this.workflow.definition(c.workflowDefinitionId);
    const s = statusOf(wf, c.status);
    if (!s || (s.sla !== 'RUNNING' && s.sla !== 'REVISION_RUNNING')) return;
    const tier = await this.prisma.turnaroundTier.findUnique({ where: { id: c.tierId } });
    const { atRiskRemainingBps } = await this.settings.get('sla.rules');
    const due = c.slaDueAt.getTime();
    const atRisk =
      due - Math.round(((tier?.durationMinutes ?? 0) * 60_000 * atRiskRemainingBps) / 10_000);
    for (const [kind, at] of [
      ['AT_RISK', atRisk],
      ['DUE', due + 1000],
    ] as const) {
      if (at < Date.now() - 60_000 && kind === 'AT_RISK') continue;
      const dedupeKey = `sla:${c.id}:${kind}:${due}`;
      const r = await this.queue.enqueue(
        SLA_JOB,
        { caseId: c.id, kind },
        { runAt: new Date(at), dedupeKey, maxAttempts: 3 },
      );
      if (!r.deduped)
        await this.scheduler.wake({
          at: new Date(at),
          types: [SLA_JOB],
          reason: SLA_JOB,
          dedupeId: dedupeKey,
        });
    }
  }

  private async staffToTell(c: Case): Promise<string[]> {
    const ops = await this.prisma.membership.findMany({
      where: {
        status: 'ACTIVE',
        organization: { isInternal: true },
        role: { code: { in: ['OPERATIONS'] } },
      },
      select: { userId: true },
      take: 50,
    });
    return [
      ...new Set([
        ...(c.assignedDesignerId ? [c.assignedDesignerId] : []),
        ...ops.map((o) => o.userId),
      ]),
    ];
  }

  async check(caseId: string, kind: 'AT_RISK' | 'DUE'): Promise<{ risk: string }> {
    const c = await this.prisma.case.findUnique({ where: { id: caseId }, include: { tier: true } });
    if (!c) return { risk: 'GONE' };
    const { atRiskRemainingBps } = await this.settings.get('sla.rules');
    const { risk } = slaRisk(c, c.tier.durationMinutes, atRiskRemainingBps);
    const dueAt = c.slaDueAt?.toISOString().replace('T', ' ').slice(0, 16) ?? '';
    if (risk === 'BREACHED' && !c.slaBreached && !c.slaStoppedAt) {
      await this.markBreached(c);
    } else if (risk === 'AT_RISK' && kind === 'AT_RISK') {
      await this.notifications.notifyUsers(
        await this.staffToTell(c),
        'SLA_AT_RISK',
        { caseRef: c.reference, dueAt },
        {
          caseId: c.id,
          data: { caseRef: c.reference },
        },
      );
    }
    return { risk };
  }

  private async markBreached(c: Case): Promise<boolean> {
    const r = await this.prisma.case.updateMany({
      where: { id: c.id, slaBreached: false },
      data: { slaBreached: true },
    });
    if (r.count === 0) return false;
    await this.audit.record({
      action: 'case.sla.breached',
      entityType: 'Case',
      entityId: c.id,
      actorType: 'SYSTEM',
      onBehalfOfOrgId: c.organizationId,
      after: { status: c.status, slaDueAt: c.slaDueAt },
    });
    await this.notifications.notifyUsers(
      await this.staffToTell(c),
      'SLA_BREACHED',
      {
        caseRef: c.reference,
        dueAt: c.slaDueAt?.toISOString().replace('T', ' ').slice(0, 16) ?? '',
      },
      { caseId: c.id, data: { caseRef: c.reference } },
    );
    return true;
  }

  /** Hourly sweep: running clocks past due and not yet flagged. */
  async scan(now = new Date()): Promise<number> {
    const rows = await this.prisma.case.findMany({
      where: { slaBreached: false, slaStoppedAt: null, slaPausedAt: null, slaDueAt: { lt: now } },
      take: 500,
    });
    let n = 0;
    for (const c of rows) {
      const wf = await this.workflow.definition(c.workflowDefinitionId);
      const s = statusOf(wf, c.status);
      if (!s || (s.sla !== 'RUNNING' && s.sla !== 'REVISION_RUNNING')) continue;
      if (await this.markBreached(c)) n++;
    }
    return n;
  }
}
