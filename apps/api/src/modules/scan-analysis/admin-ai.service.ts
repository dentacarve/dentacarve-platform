import { Inject, Injectable } from '@nestjs/common';
import type { AdminAiOverview, UpdateAiSettingsRequest } from '@dd/shared';
import { PRISMA, type Db } from '../../db/prisma.module';
import { WorkerClient } from '../../infra/worker/worker-client';
import { AdminService } from '../config-centre/admin.service';
import { SettingsService } from '../config-centre/settings.service';
import { AiDraftService } from './ai-draft.service';

@Injectable()
export class AdminAiService {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    private readonly settings: SettingsService,
    private readonly adminSettings: AdminService,
    private readonly drafts: AiDraftService,
    private readonly worker: WorkerClient,
  ) {}

  async overview(): Promise<AdminAiOverview> {
    const since = new Date(Date.now() - 7 * 86_400_000);
    const [draft, quality, caseTypes, agg, blocked, warned, draftsReady] = await Promise.all([
      this.settings.get('ai.draft'),
      this.settings.get('scans.quality'),
      this.prisma.caseType.findMany({
        where: { enabled: true },
        orderBy: { sortOrder: 'asc' },
        select: { code: true, name: true },
      }),
      this.prisma.scanAnalysis.aggregate({
        where: { status: 'DONE', completedAt: { gte: since } },
        _avg: { score: true },
        _count: { _all: true },
      }),
      this.prisma.scanAnalysis.count({ where: { verdict: 'BLOCK', completedAt: { gte: since } } }),
      this.prisma.scanAnalysis.count({ where: { verdict: 'WARN', completedAt: { gte: since } } }),
      this.prisma.aiDraft.count({ where: { status: 'READY', completedAt: { gte: since } } }),
    ]);
    return {
      providers: this.drafts.listProviders(),
      draft,
      quality,
      caseTypes,
      stats: {
        analysesLast7d: agg._count._all,
        averageScore: agg._avg.score === null ? null : Math.round(agg._avg.score),
        blocked,
        warned,
        draftsReady,
      },
      workerConfigured: this.worker.isConfigured(),
    };
  }

  async update(
    userId: string,
    perms: ReadonlySet<string>,
    body: UpdateAiSettingsRequest,
  ): Promise<AdminAiOverview> {
    if (body.draft)
      await this.adminSettings.putSetting(userId, perms, 'ai.draft', {
        scopeType: 'GLOBAL',
        value: body.draft,
      } as never);
    if (body.quality)
      await this.adminSettings.putSetting(userId, perms, 'scans.quality', {
        scopeType: 'GLOBAL',
        value: body.quality,
      } as never);
    return this.overview();
  }
}
