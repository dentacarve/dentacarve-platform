import { Controller, Get, HttpStatus, Inject, Res } from '@nestjs/common';
import { ApiOkResponse, ApiTags, ApiOperation } from '@nestjs/swagger';
import { type HealthResponse } from '@dd/shared';
import type { Response } from 'express';
import { APP_CONFIG, type AppConfig } from '../config/config.module';
import { PRISMA, type Db } from '../db/prisma.module';
import { Public } from '../common/auth.decorators';
import { WorkerClient } from '../infra/worker/worker-client';

const started = Date.now();

@ApiTags('health')
@Public()
@Controller('health')
export class HealthController {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly worker: WorkerClient,
  ) {}

  private workerCache: { at: number; ok: boolean; latencyMs: number } | null = null;

  /**
   * Uptime check for an external pinger (UptimeRobot / Better Stack, every
   * 1-5 min). Never touches the database (Neon cost rule); checks the API
   * process and the Python worker (cached 60 s). 503 when a dependency is down.
   */
  @Get('uptime')
  @ApiOperation({ summary: 'Uptime probe for external pingers (API + worker, no DB)' })
  async uptime(@Res({ passthrough: true }) res: Response) {
    let worker: 'ok' | 'down' | 'not_configured' = 'not_configured';
    let workerLatencyMs: number | null = null;
    if (this.worker.isConfigured()) {
      const c = this.workerCache;
      if (c && Date.now() - c.at < 60_000) {
        worker = c.ok ? 'ok' : 'down';
        workerLatencyMs = c.latencyMs;
      } else {
        const p = await this.worker.ping();
        this.workerCache = { at: Date.now(), ok: Boolean(p?.ok), latencyMs: p?.latencyMs ?? 0 };
        worker = p?.ok ? 'ok' : 'down';
        workerLatencyMs = p?.latencyMs ?? null;
      }
    }
    const ok = worker !== 'down';
    if (!ok) res.status(HttpStatus.SERVICE_UNAVAILABLE);
    res.setHeader('Cache-Control', 'no-store');
    return {
      status: ok ? 'ok' : 'degraded',
      version: this.config.APP_VERSION,
      time: new Date().toISOString(),
      checks: { api: 'ok', worker, workerLatencyMs },
    };
  }

  /**
   * Deep health: pings the database. Point uptime monitors at /v1/health/live
   * instead (or at most hourly here) — a frequent DB ping keeps Neon awake
   * 24/7 (docs/NEON-COMPUTE-COST lesson from the earlier app).
   */
  @Get()
  @ApiOperation({ summary: 'Readiness: database + providers' })
  @ApiOkResponse({ description: 'API and database are healthy' })
  async health(@Res({ passthrough: true }) res: Response): Promise<HealthResponse> {
    const t0 = performance.now();
    let db: HealthResponse['checks'][string];
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      db = { status: 'ok', latencyMs: Math.round((performance.now() - t0) * 10) / 10 };
    } catch (e) {
      db = {
        status: 'down',
        error: this.config.isProduction ? 'unreachable' : (e as Error).message.split('\n')[0],
      };
    }
    const ok = db.status === 'ok';
    if (!ok) res.status(HttpStatus.SERVICE_UNAVAILABLE);
    return {
      status: ok ? 'ok' : 'down',
      version: this.config.APP_VERSION,
      time: new Date().toISOString(),
      uptimeSeconds: Math.round((Date.now() - started) / 1000),
      checks: { db },
    };
  }

  /** Liveness only — no DB call. Safe for frequent uptime pings. */
  @Get('live')
  @ApiOperation({ summary: 'Liveness probe' })
  live(): { status: 'ok'; version: string } {
    return { status: 'ok', version: this.config.APP_VERSION };
  }
}
