/**
 * In-house alerting (BRD FR-194). Rules are DB rows (AlertRule, seeded from
 * @dd/shared ALERT_RULE_SEEDS, editable in admin). The hourly cron at :30
 * evaluates them — no extra schedule (Neon cost rule); exact SLA timers stay
 * on the scheduler. A rule fires when its measured value >= threshold;
 * the same rule + subject (dedupe key) is not re-sent inside the cooldown.
 * Channels: IN_APP (+ push) to platform staff with monitoring permissions, and
 * EMAIL (Resend; log-only locally) to ALERT_EMAILS or those staff.
 */
import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import {
  type AlertEvaluation,
  type AlertEventDto,
  type AlertKind,
  type AlertRuleDto,
  type UpdateAlertRuleRequest,
} from '@dd/shared';
import { type AlertRule, Prisma } from '@prisma/client';
import { AppError } from '../../common/app-error';
import { logger } from '../../common/logger';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { PRISMA, type Db } from '../../db/prisma.module';
import { WorkerClient } from '../../infra/worker/worker-client';
import { AuditService } from '../audit/audit.service';
import { CronService } from '../internal/cron.service';
import { NotificationsService } from '../notifications/notifications.service';

interface Measurement {
  dedupeKey: string;
  value: number;
  message: string;
}

const STAFF_PERMS = ['monitoring.view', 'monitoring.manage'];

@Injectable()
export class AlertsService implements OnModuleInit {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly worker: WorkerClient,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
    private readonly cron: CronService,
  ) {}

  onModuleInit(): void {
    this.cron.register('alerts.evaluate', async () => ({ ...(await this.evaluate()) }));
  }

  dto(r: AlertRule): AlertRuleDto {
    return {
      id: r.id,
      code: r.code,
      name: r.name,
      kind: r.kind as AlertKind,
      enabled: r.enabled,
      threshold: r.threshold,
      windowMinutes: r.windowMinutes,
      params: (r.params ?? {}) as Record<string, unknown>,
      channels: r.channels as AlertRuleDto['channels'],
      cooldownMinutes: r.cooldownMinutes,
      lastEvaluatedAt: r.lastEvaluatedAt?.toISOString() ?? null,
      lastValue: r.lastValue,
      lastFiredAt: r.lastFiredAt?.toISOString() ?? null,
    };
  }

  async listRules(): Promise<AlertRuleDto[]> {
    const rows = await this.prisma.alertRule.findMany({ orderBy: { code: 'asc' } });
    return rows.map((r) => this.dto(r));
  }

  async updateRule(
    userId: string,
    code: string,
    body: UpdateAlertRuleRequest,
  ): Promise<AlertRuleDto> {
    const before = await this.prisma.alertRule.findUnique({ where: { code } });
    if (!before) throw new AppError('NOT_FOUND', 'Alert rule not found');
    const { reason, params, ...rest } = body;
    const after = await this.prisma.alertRule.update({
      where: { code },
      data: {
        ...rest,
        ...(params ? { params: params as Prisma.InputJsonValue } : {}),
        updatedById: userId,
      },
    });
    await this.audit.record({
      action: 'alert_rule.updated',
      entityType: 'AlertRule',
      entityId: after.id,
      actorUserId: userId,
      before: this.dto(before),
      after: this.dto(after),
      reason: reason ?? null,
    });
    return this.dto(after);
  }

  async events(limit = 100): Promise<AlertEventDto[]> {
    const rows = await this.prisma.alertEvent.findMany({
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(limit, 1), 500),
      include: { rule: { select: { code: true, kind: true } } },
    });
    return rows.map((e) => ({
      id: e.id,
      ruleCode: e.rule.code,
      kind: e.rule.kind as AlertKind,
      dedupeKey: e.dedupeKey,
      value: e.value,
      message: e.message,
      channels: e.channels,
      createdAt: e.createdAt.toISOString(),
    }));
  }

  // ── measurement per kind ────────────────────────────────────────────

  private async measure(rule: AlertRule, now: Date): Promise<Measurement[]> {
    const since = new Date(now.getTime() - rule.windowMinutes * 60_000);
    switch (rule.kind as AlertKind) {
      case 'ERROR_SPIKE': {
        const groups = await this.prisma.errorEvent.groupBy({
          by: ['fingerprint'],
          where: { createdAt: { gte: since } },
          _count: { _all: true },
          having: { fingerprint: { _count: { gte: Math.max(1, rule.threshold) } } },
          orderBy: { _count: { fingerprint: 'desc' } },
          take: 20,
        });
        const out: Measurement[] = [];
        for (const g of groups) {
          const sample = await this.prisma.errorEvent.findFirst({
            where: { fingerprint: g.fingerprint },
            orderBy: { createdAt: 'desc' },
            select: { message: true, source: true, route: true },
          });
          out.push({
            dedupeKey: `${rule.code}:${g.fingerprint}`,
            value: g._count._all,
            message: `${g._count._all} errors in ${rule.windowMinutes} min (${sample?.source ?? '?'}${sample?.route ? ` ${sample.route}` : ''}): ${(sample?.message ?? '').slice(0, 160)}`,
          });
        }
        return out;
      }
      case 'SLA_BREACH': {
        const n = await this.prisma.case.count({
          where: { slaBreached: true, slaDueAt: { gte: since, lte: now } },
        });
        return [
          {
            dedupeKey: rule.code,
            value: n,
            message: `${n} case(s) missed their SLA in the last ${rule.windowMinutes} min`,
          },
        ];
      }
      case 'FAILED_JOBS': {
        const [dead, cronFailed] = await Promise.all([
          this.prisma.job.count({ where: { status: 'DEAD', updatedAt: { gte: since } } }),
          this.prisma.jobRun.count({
            where: { status: 'FAILED', cronName: { not: null }, startedAt: { gte: since } },
          }),
        ]);
        return [
          {
            dedupeKey: rule.code,
            value: dead + cronFailed,
            message: `${dead} dead-lettered job(s) and ${cronFailed} failed cron task(s) in the last ${rule.windowMinutes} min`,
          },
        ];
      }
      case 'WEBHOOK_FAILURES': {
        const n = await this.prisma.webhookEvent.count({
          where: { status: 'FAILED', receivedAt: { gte: since } },
        });
        const orphaned = await this.prisma.payment.count({
          where: { status: 'ORPHANED', createdAt: { gte: since } },
        });
        return [
          {
            dedupeKey: rule.code,
            value: n + orphaned,
            message: `${n} payment webhook(s) failed and ${orphaned} orphaned payment(s) in the last ${rule.windowMinutes} min`,
          },
        ];
      }
      case 'WORKER_UNREACHABLE': {
        const p = await this.worker.ping();
        if (!p) return []; // no worker configured (in-process fallback)
        return [
          {
            dedupeKey: rule.code,
            value: p.ok ? 0 : 1,
            message: p.ok
              ? 'Worker reachable'
              : `Python worker health check failed (${p.error ?? 'unknown'}) after ${p.latencyMs} ms`,
          },
        ];
      }
      case 'DB_LATENCY': {
        const samples: number[] = [];
        for (let i = 0; i < 3; i++) {
          const t0 = performance.now();
          await this.prisma.$queryRaw`SELECT 1`;
          samples.push(performance.now() - t0);
        }
        samples.sort((a, b) => a - b);
        const ms = Math.round(samples[1]!);
        return [
          {
            dedupeKey: rule.code,
            value: ms,
            message: `Database round trip ${ms} ms (median of 3)`,
          },
        ];
      }
      default:
        return [];
    }
  }

  // ── evaluation ──────────────────────────────────────────────────────

  async evaluate(now = new Date()): Promise<AlertEvaluation> {
    const rules = await this.prisma.alertRule.findMany({ where: { enabled: true } });
    const result: AlertEvaluation = { evaluated: 0, fired: [], suppressed: 0 };
    for (const rule of rules) {
      let ms: Measurement[];
      try {
        ms = await this.measure(rule, now);
      } catch (e) {
        logger().event(
          'error',
          'alert rule evaluation failed',
          { rule: rule.code, error: (e as Error).message },
          'Alerts',
        );
        continue;
      }
      result.evaluated++;
      const top = ms.reduce((m, x) => Math.max(m, x.value), 0);
      let firedAny = false;
      for (const m of ms) {
        if (m.value < rule.threshold || m.value === 0) continue;
        const recent = await this.prisma.alertEvent.findFirst({
          where: {
            dedupeKey: m.dedupeKey,
            createdAt: { gte: new Date(now.getTime() - rule.cooldownMinutes * 60_000) },
          },
          select: { id: true },
        });
        if (recent) {
          result.suppressed++;
          continue;
        }
        await this.fire(rule, m);
        firedAny = true;
        result.fired.push({ code: rule.code, dedupeKey: m.dedupeKey, value: m.value });
      }
      await this.prisma.alertRule.update({
        where: { id: rule.id },
        data: {
          lastEvaluatedAt: now,
          lastValue: top,
          ...(firedAny ? { lastFiredAt: now } : {}),
        },
      });
    }
    return result;
  }

  private async staffRecipients(): Promise<{ userIds: string[]; emails: string[] }> {
    const rows = await this.prisma.membership.findMany({
      where: {
        status: 'ACTIVE',
        organization: { isInternal: true },
        user: { status: 'ACTIVE', deletedAt: null },
        role: { permissions: { some: { permission: { code: { in: STAFF_PERMS } } } } },
      },
      select: {
        userId: true,
        user: {
          select: {
            identifiers: {
              where: { type: 'EMAIL', verifiedAt: { not: null } },
              select: { value: true },
            },
          },
        },
      },
    });
    return {
      userIds: [...new Set(rows.map((r) => r.userId))],
      emails: [...new Set(rows.flatMap((r) => r.user.identifiers.map((i) => i.value)))],
    };
  }

  private async fire(rule: AlertRule, m: Measurement): Promise<void> {
    await this.prisma.alertEvent.create({
      data: {
        ruleId: rule.id,
        dedupeKey: m.dedupeKey,
        value: m.value,
        message: m.message.slice(0, 1000),
        channels: rule.channels,
      },
    });
    logger().event(
      'warn',
      'alert fired',
      { rule: rule.code, dedupeKey: m.dedupeKey, value: m.value },
      'Alerts',
    );
    const staff = await this.staffRecipients();
    const vars = { ruleName: rule.name, message: m.message };
    if (rule.channels.includes('IN_APP') && staff.userIds.length)
      await this.notifications.notifyUsers(staff.userIds, 'ADMIN_ALERT', vars, {
        data: { alertRule: rule.code },
      });
    if (rule.channels.includes('EMAIL')) {
      const to = this.config.ALERT_EMAILS.length ? this.config.ALERT_EMAILS : staff.emails;
      for (const email of to)
        await this.notifications.sendDirectEmail(email, 'ADMIN_ALERT_EMAIL', vars);
    }
  }
}
