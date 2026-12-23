/**
 * Data retention purge (BRD 9.4, HIPAA minimum necessary, GDPR Art. 5(1)(e)).
 * Runs inside the hourly cron (:30 — no extra schedule, Neon cost rule) in
 * bounded batches. File bodies are deleted from storage; the CaseFile row is
 * kept (soft-deleted) as part of the 7-year case record. Audit, PHI-access
 * and consent logs are never purged here (DB triggers refuse it < 7 years).
 */
import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { INPUT_FILE_KINDS, OUTPUT_FILE_KINDS, PREVIEW_FILE_KINDS } from '@dd/shared';
import { logger } from '../../common/logger';
import { PRISMA, type Db } from '../../db/prisma.module';
import { STORAGE, type Storage } from '../../infra/storage/storage';
import { AuditService } from '../audit/audit.service';
import { SettingsService } from '../config-centre/settings.service';
import { CronService } from '../internal/cron.service';

const FILE_BATCH = 200;
const DAY = 86_400_000;

export interface PurgeReport {
  originals: number;
  workingCopies: number;
  previews: number;
  outputs: number;
  exports: number;
  errorEvents: number;
  jobRuns: number;
  jobs: number;
  alertEvents: number;
  otpChallenges: number;
  rateLimits: number;
}

@Injectable()
export class RetentionService implements OnModuleInit {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    @Inject(STORAGE) private readonly storage: Storage,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
    private readonly cron: CronService,
  ) {}

  onModuleInit(): void {
    this.cron.register('retention.purge', async () => ({ ...(await this.purge()) }));
  }

  /** Soft-delete + remove from storage the files of cases finished before `cutoff`. */
  private async purgeFiles(
    label: string,
    where: { kind: { in: string[] }; isOriginal?: boolean },
    days: number,
    now: Date,
  ): Promise<number> {
    const cutoff = new Date(now.getTime() - days * DAY);
    const files = await this.prisma.caseFile.findMany({
      where: {
        ...where,
        deletedAt: null,
        case: {
          OR: [{ completedAt: { lt: cutoff } }, { cancelledAt: { lt: cutoff } }],
        },
      },
      select: { id: true, storageKey: true, caseId: true },
      take: FILE_BATCH,
    });
    let n = 0;
    for (const f of files) {
      try {
        await this.storage.delete(f.storageKey);
        await this.prisma.caseFile.update({
          where: { id: f.id },
          data: { deletedAt: now, meta: { purgedBy: 'retention', policy: label, days } },
        });
        n++;
      } catch (e) {
        logger().event(
          'warn',
          'retention: file purge failed',
          { fileId: f.id, error: (e as Error).message },
          'Retention',
        );
      }
    }
    if (n > 0)
      await this.audit.record({
        action: 'retention.files.purged',
        entityType: 'CaseFile',
        actorType: 'SYSTEM',
        actorUserId: null,
        after: {
          policy: label,
          days,
          count: n,
          caseIds: [...new Set(files.map((f) => f.caseId))].slice(0, 50),
        },
      });
    return n;
  }

  async purge(now = new Date()): Promise<PurgeReport> {
    const [originalsDays, workingDays, previewsDays, outputsDays, monitoringDays, otpHours] =
      await Promise.all([
        this.settings.get('retention.caseFilesDays'),
        this.settings.get('retention.workingCopiesDays'),
        this.settings.get('retention.previewsDays'),
        this.settings.get('retention.outputsDays'),
        this.settings.get('retention.monitoringDays'),
        this.settings.get('retention.otpHours'),
      ]);
    const inputs = [...INPUT_FILE_KINDS];
    const report: PurgeReport = {
      originals: await this.purgeFiles(
        'retention.caseFilesDays',
        { kind: { in: inputs }, isOriginal: true },
        originalsDays,
        now,
      ),
      workingCopies: await this.purgeFiles(
        'retention.workingCopiesDays',
        { kind: { in: inputs }, isOriginal: false },
        workingDays,
        now,
      ),
      previews: await this.purgeFiles(
        'retention.previewsDays',
        { kind: { in: [...PREVIEW_FILE_KINDS] } },
        previewsDays,
        now,
      ),
      outputs: await this.purgeFiles(
        'retention.outputsDays',
        { kind: { in: [...OUTPUT_FILE_KINDS] } },
        outputsDays,
        now,
      ),
      exports: 0,
      errorEvents: 0,
      jobRuns: 0,
      jobs: 0,
      alertEvents: 0,
      otpChallenges: 0,
      rateLimits: 0,
    };

    // Expired personal-data exports.
    const expired = await this.prisma.dataExport.findMany({
      where: { status: 'READY', expiresAt: { lt: now } },
      select: { id: true, storageKey: true },
      take: FILE_BATCH,
    });
    for (const e of expired) {
      if (e.storageKey) await this.storage.delete(e.storageKey).catch(() => undefined);
      await this.prisma.dataExport.update({
        where: { id: e.id },
        data: { status: 'EXPIRED', storageKey: null },
      });
      report.exports++;
    }

    const monCutoff = new Date(now.getTime() - monitoringDays * DAY);
    report.errorEvents = (
      await this.prisma.errorEvent.deleteMany({ where: { createdAt: { lt: monCutoff } } })
    ).count;
    report.jobRuns = (
      await this.prisma.jobRun.deleteMany({ where: { startedAt: { lt: monCutoff } } })
    ).count;
    report.jobs = (
      await this.prisma.job.deleteMany({
        where: { status: { in: ['SUCCEEDED', 'CANCELLED'] }, updatedAt: { lt: monCutoff } },
      })
    ).count;
    report.alertEvents = (
      await this.prisma.alertEvent.deleteMany({ where: { createdAt: { lt: monCutoff } } })
    ).count;
    const otpCutoff = new Date(now.getTime() - otpHours * 3_600_000);
    report.otpChallenges = (
      await this.prisma.otpChallenge.deleteMany({ where: { createdAt: { lt: otpCutoff } } })
    ).count;
    report.rateLimits = (
      await this.prisma.rateLimit.deleteMany({
        where: {
          windowStart: { lt: otpCutoff },
          OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }],
        },
      })
    ).count;
    return report;
  }
}
