/**
 * Scanner-cloud integrations (Phase 4: integrations-ai).
 *
 *  connect      NONE (MOCK, SHARE_LINK, DEXIS), API key, or OAuth2 (+PKCE; state is
 *               an encrypted, expiring envelope) → ScannerConnection, credentials
 *               envelope-encrypted with FieldCryptoService (field "ScannerConnection.credentials").
 *  sync         `scanner.sync` job per connection: listIncoming → ScannerImport rows,
 *               deduped by (org, connector, externalId). Triggered by the hourly cron
 *               task `scanner.poll` (Neon rule: no more often than hourly), by vendor
 *               webhooks, on connect, or by "Sync now".
 *  import       ScannerImport → new DRAFT case (channel SCANNER_CLOUD, idempotent per
 *               import) or attach to an existing DRAFT/ON_HOLD case; files are copied
 *               into private storage, slotted by kind, and the scan pre-check runs.
 *  share/email  paste a download link, or email scans to a private address (inbound
 *               webhook) → staged import in the inbox.
 *  push back    finished design sent back to the vendor where supported.
 * Every sync writes an IntegrationSyncLog row (admin "sync logs").
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import {
  type AdminIntegrationsOverview,
  type ConnectorInfo,
  type ConnectScannerRequest,
  type ConnectScannerResponse,
  type ImportToCaseRequest,
  InputSlotSchema,
  type IntegrationSyncLogDto,
  type Paginated,
  type ScannerConnectionDto,
  type ScannerConnectorCode,
  type ScannerImportDto,
  type ShareLinkImportRequest,
  type SyncResult,
  type UpdateConnectorRequest,
} from '@dd/shared';
import type { Prisma, ScannerConnection, ScannerImport } from '@prisma/client';
import { z } from 'zod';
import { AppError } from '../../common/app-error';
import type { AccessContext } from '../../common/auth.decorators';
import { logger } from '../../common/logger';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { PRISMA, type Db } from '../../db/prisma.module';
import { FieldCryptoService } from '../../infra/crypto/field-crypto';
import { JOB_QUEUE, type JobQueue, PermanentJobError } from '../../infra/jobs/job-queue';
import { JobRunner } from '../../infra/jobs/job-runner';
import { errorText } from '../../infra/jobs/postgres-job-queue';
import { SCHEDULER, type Scheduler } from '../../infra/scheduler/scheduler';
import {
  type ConnectorCredentials,
  type ExternalOrder,
  type ExternalScanFile,
  type FetchedFile,
  kindForScanFile,
  PartnerAccessRequiredError,
  ReauthRequiredError,
  type ScannerConnector,
} from '../../infra/scanners/connector';
import { MockScannerConnector } from '../../infra/scanners/mock.connector';
import { pkcePair } from '../../infra/scanners/oauth2';
import { ScannerRegistry } from '../../infra/scanners/scanners.module';
import { ShareLinkError } from '../../infra/scanners/share-link.connector';
import { buildStorageKey, extensionOf, STORAGE, type Storage } from '../../infra/storage/storage';
import { AnalyticsService } from '../analytics/analytics.service';
import { AuditService } from '../audit/audit.service';
import { CasesService, INPUT_EDITABLE } from '../cases/cases.service';
import { AdminService } from '../config-centre/admin.service';
import { SettingsService } from '../config-centre/settings.service';
import { CronService } from '../internal/cron.service';
import { ScanAnalysisService } from '../scan-analysis/scan-analysis.service';

export const SCANNER_SYNC_JOB = 'scanner.sync';
export const SCANNER_POLL_CRON = 'scanner.poll';
const CRED_FIELD = 'ScannerConnection.credentials';
const PATIENT_FIELD = 'ScannerImport.patientRef';
const INBOUND_FIELD = 'ScannerConnection.inboundToken';
const PUSH_ONLY: ScannerConnectorCode[] = ['SHARE_LINK', 'DEXIS'];

type StagedFile = {
  externalFileId: string;
  name: string;
  kind: string;
  sizeBytes: number | null;
  fileId?: string | null;
  stagedKey?: string;
};

export const EmailInSchema = z.object({
  messageId: z.string().min(1).max(256),
  from: z.string().max(320).optional(),
  subject: z.string().max(500).optional(),
  attachments: z
    .array(
      z.object({
        filename: z.string().min(1).max(255),
        contentType: z.string().max(128).optional(),
        contentBase64: z.string().min(1),
      }),
    )
    .max(20),
});
export type EmailInPayload = z.infer<typeof EmailInSchema>;

@Injectable()
export class IntegrationsService implements OnModuleInit {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    @Inject(STORAGE) private readonly storage: Storage,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
    @Inject(SCHEDULER) private readonly scheduler: Scheduler,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly runner: JobRunner,
    private readonly cron: CronService,
    private readonly registry: ScannerRegistry,
    private readonly crypto: FieldCryptoService,
    private readonly settings: SettingsService,
    private readonly adminSettings: AdminService,
    private readonly cases: CasesService,
    private readonly analyses: ScanAnalysisService,
    private readonly audit: AuditService,
    private readonly analytics: AnalyticsService,
  ) {}

  onModuleInit(): void {
    this.runner.register<{ connectionId: string; trigger?: string }>(
      SCANNER_SYNC_JOB,
      async (p) => {
        if (!p?.connectionId) throw new PermanentJobError('bad payload');
        return this.sync(p.connectionId, p.trigger ?? 'POLL');
      },
    );
    this.cron.register(SCANNER_POLL_CRON, () => this.pollAll());
  }

  // ── connectors ─────────────────────────────────────────────────────

  private connector(code: ScannerConnectorCode): ScannerConnector {
    const c = this.registry.get(code);
    if (!c) throw new AppError('NOT_FOUND', 'Unknown scanner connector');
    return c;
  }

  async connectorInfos(orgId?: string): Promise<ConnectorInfo[]> {
    const s = await this.settings.get(
      'integrations.scanners',
      orgId ? { ORGANIZATION: orgId } : {},
    );
    return this.registry.all().map((c) => {
      const configured = c.isConfigured();
      const devOnly = c.info.availability === 'DEV_ONLY';
      return {
        ...c.info,
        enabled: (s.connectors[c.info.code] ?? false) && (!devOnly || configured),
        configured,
      };
    });
  }

  private async assertEnabled(
    orgId: string,
    code: ScannerConnectorCode,
  ): Promise<ScannerConnector> {
    const info = (await this.connectorInfos(orgId)).find((i) => i.code === code);
    if (!info?.enabled)
      throw new AppError('PRECONDITION_FAILED', 'This scanner connection is not available');
    return this.connector(code);
  }

  // ── credentials ────────────────────────────────────────────────────

  private seal(c: ConnectorCredentials): string {
    return this.crypto.encrypt(JSON.stringify(c), CRED_FIELD);
  }

  private open(conn: ScannerConnection): ConnectorCredentials {
    if (!conn.credentials) return {};
    try {
      return JSON.parse(this.crypto.decrypt(conn.credentials, CRED_FIELD)) as ConnectorCredentials;
    } catch {
      return {};
    }
  }

  private inboundAddress(token: string): string {
    return `scans+${token}@${this.config.SCANNER_EMAIL_IN_DOMAIN}`;
  }

  // ── DTOs ───────────────────────────────────────────────────────────

  private connDto(
    c: ScannerConnection & { _count?: { imports: number } },
    extra: { inboundAddress?: string | null } = {},
  ): ScannerConnectionDto {
    return {
      id: c.id,
      organizationId: c.organizationId,
      connector: c.connector as ScannerConnectorCode,
      connectorName:
        this.registry.get(c.connector as ScannerConnectorCode)?.info.name ?? c.connector,
      status: c.status as ScannerConnectionDto['status'],
      displayName: c.displayName,
      externalAccountId: c.externalAccountId,
      lastSyncAt: c.lastSyncAt?.toISOString() ?? null,
      lastSyncStatus: c.lastSyncStatus,
      lastError: c.lastError,
      ...(extra.inboundAddress !== undefined ? { inboundAddress: extra.inboundAddress } : {}),
      importsCount: c._count?.imports ?? 0,
      createdAt: c.createdAt.toISOString(),
    };
  }

  private async importDto(i: ScannerImport, withPatient: boolean): Promise<ScannerImportDto> {
    const ref = i.caseId
      ? await this.prisma.case.findUnique({ where: { id: i.caseId }, select: { reference: true } })
      : null;
    return {
      id: i.id,
      connectionId: i.connectionId,
      connector: i.connector as ScannerConnectorCode,
      externalId: i.externalId,
      title: i.title,
      ...(withPatient ? { patientRef: this.crypto.decryptOpt(i.patientRef, PATIENT_FIELD) } : {}),
      scannedAt: i.scannedAt?.toISOString() ?? null,
      status: i.status as ScannerImportDto['status'],
      caseId: i.caseId,
      caseReference: ref?.reference ?? null,
      files: (i.files as StagedFile[]).map(({ externalFileId, name, kind, sizeBytes, fileId }) => ({
        externalFileId: externalFileId.startsWith('http') ? name : externalFileId,
        name,
        kind,
        sizeBytes,
        fileId: fileId ?? null,
      })),
      teeth: i.teeth,
      suggestedCaseTypeCode: i.suggestedCaseTypeCode,
      error: i.error,
      createdAt: i.createdAt.toISOString(),
    };
  }

  // ── customer: connections ──────────────────────────────────────────

  async listConnections(orgId: string): Promise<ScannerConnectionDto[]> {
    const rows = await this.prisma.scannerConnection.findMany({
      where: { organizationId: orgId, status: { not: 'DISCONNECTED' } },
      include: { _count: { select: { imports: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((r) => this.connDto(r));
  }

  private async ownConnection(orgId: string, id: string): Promise<ScannerConnection> {
    const c = await this.prisma.scannerConnection.findFirst({
      where: { id, organizationId: orgId },
    });
    if (!c || c.status === 'DISCONNECTED') throw new AppError('NOT_FOUND', 'Connection not found');
    return c;
  }

  async connect(
    userId: string,
    orgId: string,
    body: ConnectScannerRequest,
  ): Promise<ConnectScannerResponse> {
    const conn = await this.assertEnabled(orgId, body.connector);
    if (conn.info.auth === 'OAUTH2') {
      if (!conn.isConfigured() || !conn.authorizeUrl)
        throw new AppError(
          'PRECONDITION_FAILED',
          `${conn.info.name} needs a partner agreement before customers can connect. Use a share link meanwhile.`,
        );
      const returnTo = this.checkReturnTo(body.redirectUri);
      const { verifier, challenge } = pkcePair();
      const state = this.sealState({
        orgId,
        userId,
        connector: body.connector,
        verifier,
        returnTo,
        exp: Date.now() + 10 * 60_000,
      });
      return {
        connection: null,
        authorizeUrl: conn.authorizeUrl(state, this.callbackUrl(), challenge),
      };
    }
    let account;
    if (conn.info.auth === 'API_KEY') {
      if (!body.apiKey || !conn.connectWithApiKey)
        throw new AppError('VALIDATION_FAILED', 'API key is required', [
          { path: 'apiKey', message: 'Required' },
        ]);
      account = await conn.connectWithApiKey(body.apiKey);
    } else {
      account = await conn.connectDirect!(body.accountLabel, orgId);
    }
    let inbound: string | null = null;
    let inboundHash: string | null = null;
    if (PUSH_ONLY.includes(body.connector)) {
      // One share-link/email-in connection per org per connector: reuse it.
      const existing = await this.prisma.scannerConnection.findFirst({
        where: {
          organizationId: orgId,
          connector: body.connector,
          status: { not: 'DISCONNECTED' },
        },
        include: { _count: { select: { imports: true } } },
      });
      if (existing) return { connection: this.connDto(existing), authorizeUrl: null };
      inbound = randomBytes(12).toString('base64url').replace(/[-_]/g, 'x');
      inboundHash = this.crypto.blindIndex(inbound, INBOUND_FIELD);
    }
    const c = await this.prisma.scannerConnection.create({
      data: {
        organizationId: orgId,
        connector: body.connector,
        externalAccountId: account.externalAccountId,
        displayName: account.displayName,
        credentials: this.seal(account.credentials),
        tokenExpiresAt: account.credentials.expiresAt
          ? new Date(account.credentials.expiresAt)
          : null,
        scopes: account.scopes ?? [],
        inboundTokenHash: inboundHash,
        createdById: userId,
      },
      include: { _count: { select: { imports: true } } },
    });
    await this.audit.record({
      action: 'scanner.connected',
      entityType: 'ScannerConnection',
      entityId: c.id,
      actorUserId: userId,
      onBehalfOfOrgId: orgId,
      after: { connector: c.connector, externalAccountId: c.externalAccountId },
    });
    await this.analytics.emit(
      'scanner_connected',
      { vendor: c.connector },
      { userId, orgId, key: `${c.id}:${Date.now()}` },
    );
    if (!PUSH_ONLY.includes(body.connector))
      await this.sync(c.id, 'CONNECT').catch(() => undefined);
    const fresh = await this.prisma.scannerConnection.findUniqueOrThrow({
      where: { id: c.id },
      include: { _count: { select: { imports: true } } },
    });
    return {
      connection: this.connDto(fresh, {
        inboundAddress: inbound ? this.inboundAddress(inbound) : undefined,
      }),
      authorizeUrl: null,
    };
  }

  /** New email-in address (old one stops working). Shown once. */
  async rotateInbound(orgId: string, id: string): Promise<ScannerConnectionDto> {
    const c = await this.ownConnection(orgId, id);
    if (!PUSH_ONLY.includes(c.connector as ScannerConnectorCode))
      throw new AppError(
        'PRECONDITION_FAILED',
        'Only share-link connections have an email address',
      );
    const token = randomBytes(12).toString('base64url').replace(/[-_]/g, 'x');
    const u = await this.prisma.scannerConnection.update({
      where: { id },
      data: { inboundTokenHash: this.crypto.blindIndex(token, INBOUND_FIELD) },
      include: { _count: { select: { imports: true } } },
    });
    return this.connDto(u, { inboundAddress: this.inboundAddress(token) });
  }

  async disconnect(userId: string, orgId: string, id: string): Promise<void> {
    const c = await this.ownConnection(orgId, id);
    await this.prisma.scannerConnection.update({
      where: { id },
      data: {
        status: 'DISCONNECTED',
        credentials: null,
        inboundTokenHash: null,
        disconnectedAt: new Date(),
      },
    });
    await this.audit.record({
      action: 'scanner.disconnected',
      entityType: 'ScannerConnection',
      entityId: id,
      actorUserId: userId,
      onBehalfOfOrgId: orgId,
      before: { connector: c.connector },
    });
  }

  // ── OAuth2 ─────────────────────────────────────────────────────────

  private callbackUrl(): string {
    return `${(this.config.PUBLIC_API_URL ?? `http://localhost:${this.config.PORT}`).replace(/\/+$/, '')}/v1/integrations/oauth/callback`;
  }

  private checkReturnTo(uri?: string): string | null {
    if (!uri) return null;
    const ok =
      uri.startsWith('dentaforge://') ||
      this.config.CORS_ORIGINS.some((o) => uri === o || uri.startsWith(`${o}/`));
    if (!ok)
      throw new AppError('VALIDATION_FAILED', 'redirectUri is not an allowed app origin', [
        { path: 'redirectUri', message: 'Not allowed' },
      ]);
    return uri;
  }

  private sealState(s: Record<string, unknown>): string {
    return Buffer.from(this.crypto.encrypt(JSON.stringify(s), 'oauth.state')).toString('base64url');
  }

  async oauthCallback(
    code: string,
    state: string,
  ): Promise<{ redirect: string | null; connection: ScannerConnectionDto }> {
    let s: {
      orgId: string;
      userId: string;
      connector: ScannerConnectorCode;
      verifier: string;
      returnTo: string | null;
      exp: number;
    };
    try {
      s = JSON.parse(
        this.crypto.decrypt(Buffer.from(state, 'base64url').toString('utf8'), 'oauth.state'),
      );
    } catch {
      throw new AppError('BAD_REQUEST', 'Invalid OAuth state');
    }
    if (!s?.exp || s.exp < Date.now())
      throw new AppError('BAD_REQUEST', 'The connect link expired — start again');
    const conn = this.connector(s.connector);
    if (!conn.exchangeCode) throw new AppError('BAD_REQUEST', 'Connector does not use OAuth');
    const account = await conn.exchangeCode(code, this.callbackUrl(), s.verifier);
    const c = await this.prisma.scannerConnection.upsert({
      where: {
        organizationId_connector_externalAccountId: {
          organizationId: s.orgId,
          connector: s.connector,
          externalAccountId: account.externalAccountId,
        },
      },
      create: {
        organizationId: s.orgId,
        connector: s.connector,
        externalAccountId: account.externalAccountId,
        displayName: account.displayName,
        credentials: this.seal(account.credentials),
        tokenExpiresAt: account.credentials.expiresAt
          ? new Date(account.credentials.expiresAt)
          : null,
        scopes: account.scopes ?? [],
        createdById: s.userId,
      },
      update: {
        status: 'ACTIVE',
        credentials: this.seal(account.credentials),
        lastError: null,
        disconnectedAt: null,
      },
      include: { _count: { select: { imports: true } } },
    });
    await this.audit.record({
      action: 'scanner.connected',
      entityType: 'ScannerConnection',
      entityId: c.id,
      actorUserId: s.userId,
      onBehalfOfOrgId: s.orgId,
      after: { connector: c.connector },
    });
    await this.analytics.emit(
      'scanner_connected',
      { vendor: c.connector },
      { userId: s.userId, orgId: s.orgId, key: `${c.id}:${Date.now()}` },
    );
    await this.enqueueSync(c.id, 'CONNECT');
    const redirect = s.returnTo
      ? `${s.returnTo}${s.returnTo.includes('?') ? '&' : '?'}scanner=connected`
      : null;
    return { redirect, connection: this.connDto(c) };
  }

  // ── sync ───────────────────────────────────────────────────────────

  async enqueueSync(connectionId: string, trigger: string): Promise<void> {
    await this.queue.enqueue(
      SCANNER_SYNC_JOB,
      { connectionId, trigger },
      { dedupeKey: `scanner-sync:${connectionId}`, maxAttempts: 3 },
    );
    await this.scheduler.wake({
      at: new Date(),
      types: [SCANNER_SYNC_JOB],
      reason: SCANNER_SYNC_JOB,
      dedupeId: `scanner-sync-${connectionId}-${Math.floor(Date.now() / 60_000)}`,
    });
  }

  /** Hourly cron task: queue a sync per active, pollable connection (drained in the same run). */
  async pollAll(): Promise<Record<string, unknown>> {
    const s = await this.settings.get('integrations.scanners');
    if (!s.pollEnabled) return { skipped: 'polling disabled' };
    const infos = await this.connectorInfos();
    const pollable = infos
      .filter((i) => i.enabled && i.configured && !PUSH_ONLY.includes(i.code))
      .map((i) => i.code);
    const conns = await this.prisma.scannerConnection.findMany({
      where: { status: { in: ['ACTIVE', 'ERROR'] }, connector: { in: pollable } },
      select: { id: true },
    });
    for (const c of conns) await this.enqueueSync(c.id, 'POLL');
    return { queued: conns.length };
  }

  async sync(connectionId: string, trigger: string): Promise<SyncResult> {
    const t0 = Date.now();
    const conn = await this.prisma.scannerConnection.findUnique({ where: { id: connectionId } });
    if (!conn || conn.status === 'DISCONNECTED')
      return {
        status: 'SKIPPED',
        found: 0,
        imported: 0,
        deduped: 0,
        error: 'connection not active',
      };
    const log = await this.prisma.integrationSyncLog.create({
      data: {
        connectionId,
        organizationId: conn.organizationId,
        connector: conn.connector,
        trigger,
        status: 'RUNNING',
      },
    });
    const finish = async (r: SyncResult, connPatch: Prisma.ScannerConnectionUpdateInput = {}) => {
      await this.prisma.integrationSyncLog.update({
        where: { id: log.id },
        data: {
          status: r.status,
          found: r.found,
          imported: r.imported,
          deduped: r.deduped,
          error: r.error,
          durationMs: Date.now() - t0,
          finishedAt: new Date(),
        },
      });
      await this.prisma.scannerConnection.update({
        where: { id: connectionId },
        data: {
          lastSyncAt: new Date(),
          lastSyncStatus: r.status,
          lastError: r.error,
          ...connPatch,
        },
      });
      return r;
    };
    const connector = this.registry.get(conn.connector as ScannerConnectorCode);
    if (!connector || !connector.isConfigured())
      return finish({
        status: 'SKIPPED',
        found: 0,
        imported: 0,
        deduped: 0,
        error: 'connector not configured',
      });
    const settings = await this.settings.get('integrations.scanners', {
      ORGANIZATION: conn.organizationId,
    });
    let creds = this.open(conn);
    try {
      const res = await connector.listIncoming(
        { externalAccountId: conn.externalAccountId, credentials: creds, cursor: conn.cursor },
        settings.maxPerSync,
      );
      if (res.credentials) creds = res.credentials;
      let imported = 0;
      let deduped = 0;
      const created: string[] = [];
      for (const o of res.orders) {
        const r = await this.upsertImport(conn, o);
        if (r.created) {
          imported++;
          created.push(r.id);
        } else deduped++;
      }
      await finish(
        { status: 'SUCCEEDED', found: res.orders.length, imported, deduped, error: null },
        {
          cursor: res.cursor,
          status: 'ACTIVE',
          ...(res.credentials
            ? {
                credentials: this.seal(creds),
                tokenExpiresAt: creds.expiresAt ? new Date(creds.expiresAt) : null,
              }
            : {}),
        },
      );
      if (settings.autoCreateDraft)
        for (const id of created)
          await this.importToCase(null, null, conn.organizationId, id, {}).catch((e: unknown) =>
            logger().event(
              'warn',
              'auto-draft from scanner import failed',
              { importId: id, error: errorText(e) },
              'Integrations',
            ),
          );
      return { status: 'SUCCEEDED', found: res.orders.length, imported, deduped, error: null };
    } catch (e) {
      const error = errorText(e).slice(0, 500);
      const status = e instanceof ReauthRequiredError ? 'NEEDS_REAUTH' : 'ERROR';
      await finish({ status: 'FAILED', found: 0, imported: 0, deduped: 0, error }, { status });
      if (e instanceof ReauthRequiredError || e instanceof PartnerAccessRequiredError)
        return { status: 'FAILED', found: 0, imported: 0, deduped: 0, error };
      throw e; // retry with backoff
    }
  }

  private async upsertImport(
    conn: ScannerConnection,
    o: ExternalOrder,
    staged?: StagedFile[],
  ): Promise<{ id: string; created: boolean }> {
    const existing = await this.prisma.scannerImport.findUnique({
      where: {
        organizationId_connector_externalId: {
          organizationId: conn.organizationId,
          connector: conn.connector,
          externalId: o.externalId,
        },
      },
      select: { id: true },
    });
    if (existing) return { id: existing.id, created: false };
    try {
      const row = await this.prisma.scannerImport.create({
        data: {
          connectionId: conn.id,
          organizationId: conn.organizationId,
          connector: conn.connector,
          externalId: o.externalId,
          patientRef: this.crypto.encryptOpt(o.patientRef ?? null, PATIENT_FIELD),
          title: o.title ?? null,
          scannedAt: o.scannedAt ?? null,
          teeth: o.teeth ?? [],
          suggestedCaseTypeCode: o.caseTypeCode ?? null,
          files: (staged ??
            o.files.map((f) => ({ ...f, fileId: null }))) as unknown as Prisma.InputJsonValue,
        },
      });
      return { id: row.id, created: true };
    } catch (e) {
      // Concurrent sync of the same order: unique violation → deduped.
      if ((e as { code?: string }).code === 'P2002') {
        const again = await this.prisma.scannerImport.findUniqueOrThrow({
          where: {
            organizationId_connector_externalId: {
              organizationId: conn.organizationId,
              connector: conn.connector,
              externalId: o.externalId,
            },
          },
        });
        return { id: again.id, created: false };
      }
      throw e;
    }
  }

  async syncNow(orgId: string, id: string): Promise<SyncResult> {
    await this.ownConnection(orgId, id);
    return this.sync(id, 'MANUAL');
  }

  /** Dev/test only: the MOCK account receives a new scan, then syncs. */
  async mockSimulate(orgId: string, id: string): Promise<SyncResult> {
    if (this.config.isProduction) throw new AppError('NOT_FOUND', 'Not available');
    const c = await this.ownConnection(orgId, id);
    if (c.connector !== 'MOCK')
      throw new AppError('PRECONDITION_FAILED', 'Only for the demo scanner');
    await this.prisma.scannerConnection.update({
      where: { id },
      data: { credentials: this.seal(MockScannerConnector.bump(this.open(c))) },
    });
    return this.sync(id, 'MANUAL');
  }

  // ── imports ────────────────────────────────────────────────────────

  async listImports(orgId: string, status?: string): Promise<ScannerImportDto[]> {
    const rows = await this.prisma.scannerImport.findMany({
      where: {
        organizationId: orgId,
        ...(status ? { status } : { status: { not: 'IGNORED' } }),
        connection: { status: { not: 'DISCONNECTED' } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return Promise.all(rows.map((r) => this.importDto(r, true)));
  }

  async ignore(orgId: string, id: string): Promise<ScannerImportDto> {
    const i = await this.prisma.scannerImport.findFirst({ where: { id, organizationId: orgId } });
    if (!i) throw new AppError('NOT_FOUND', 'Import not found');
    if (i.caseId) throw new AppError('CONFLICT', 'Already turned into an order');
    return this.importDto(
      await this.prisma.scannerImport.update({ where: { id }, data: { status: 'IGNORED' } }),
      true,
    );
  }

  private slotFor(
    inputs: unknown,
    kind: string,
    used: Map<string, number>,
  ): { slot: string | null; kind: string } {
    const slots = z.array(InputSlotSchema).catch([]).parse(inputs);
    const free = (k: string) =>
      slots.find((s) => s.kinds.includes(k as never) && (used.get(s.code) ?? 0) < s.maxFiles);
    let s = free(kind);
    let k = kind;
    // Whole-arch scans fill the prep slot first, then the opposing slot.
    if (!s && kind === 'SCAN_ARCH')
      for (const alt of ['SCAN_PREP', 'SCAN_OPPOSING'])
        if ((s = free(alt))) {
          k = alt;
          break;
        }
    if (!s && kind === 'SCANNER_EXPORT_ZIP')
      for (const alt of ['SCAN_PREP', 'ATTACHMENT'])
        if ((s = free(alt))) {
          k = alt;
          break;
        }
    if (!s && kind !== 'ATTACHMENT') if ((s = free('ATTACHMENT'))) k = 'ATTACHMENT';
    if (s) used.set(s.code, (used.get(s.code) ?? 0) + 1);
    return { slot: s?.code ?? null, kind: k };
  }

  /**
   * Turn an import into an order (new DRAFT case) or attach it to an existing
   * draft. Idempotent: an import already linked to a case returns it.
   * userId/access null = system (auto-create from sync) acting as the connection owner.
   */
  async importToCase(
    userId: string | null,
    access: AccessContext | null,
    orgId: string,
    importId: string,
    body: ImportToCaseRequest,
  ): Promise<ScannerImportDto> {
    const imp = await this.prisma.scannerImport.findFirst({
      where: { id: importId, organizationId: orgId },
      include: { connection: true },
    });
    if (!imp) throw new AppError('NOT_FOUND', 'Import not found');
    if (imp.caseId && ['IMPORTED', 'ATTACHED'].includes(imp.status))
      return this.importDto(imp, true);
    const actor = userId ?? imp.connection.createdById;
    const acc: AccessContext = access ?? {
      orgId,
      permissions: new Set(['case.create']),
      isStaff: false,
    };
    const defaults = await this.settings.get('integrations.scanners', { ORGANIZATION: orgId });
    let caseId: string;
    let attached = false;
    if (body.caseId) {
      const c = await this.prisma.case.findFirst({
        where: { id: body.caseId, organizationId: orgId },
        select: { id: true, status: true },
      });
      if (!c) throw new AppError('NOT_FOUND', 'Case not found');
      if (!INPUT_EDITABLE.includes(c.status))
        throw new AppError(
          'PRECONDITION_FAILED',
          'Scans can only be added to drafts or cases on hold',
        );
      caseId = c.id;
      attached = true;
    } else {
      const teeth = body.teeth ?? imp.teeth;
      if (!teeth.length)
        throw new AppError('VALIDATION_FAILED', 'Pick the teeth for this order', [
          { path: 'teeth', message: 'Required' },
        ]);
      const created = await this.cases.createOrder(
        actor,
        acc,
        [
          {
            caseTypeCode:
              body.caseTypeCode ?? imp.suggestedCaseTypeCode ?? defaults.defaultCaseTypeCode,
            tierCode: body.tierCode ?? defaults.defaultTierCode,
            teeth: teeth.map((fdi) => ({ fdi, role: 'PREP' })),
            rx: {},
            ...(imp.patientRef
              ? {
                  patientReference: this.crypto
                    .decryptOpt(imp.patientRef, PATIENT_FIELD)
                    ?.slice(0, 64),
                }
              : {}),
          },
        ],
        { channel: 'SCANNER_CLOUD', idempotencyKey: `scanner-import:${imp.id}` },
      );
      caseId = created.cases[0]!.id;
    }
    await this.prisma.scannerImport.update({
      where: { id: imp.id },
      data: { status: 'IMPORTING', caseId, error: null },
    });
    try {
      await this.copyFiles(imp, caseId, actor);
    } catch (e) {
      const msg =
        e instanceof ShareLinkError || e instanceof PartnerAccessRequiredError
          ? e.message
          : errorText(e);
      await this.prisma.scannerImport.update({
        where: { id: imp.id },
        data: { status: 'FAILED', error: msg.slice(0, 500) },
      });
      throw new AppError('UNPROCESSABLE', `Scans could not be imported: ${msg}`);
    }
    const done = await this.prisma.scannerImport.update({
      where: { id: imp.id },
      data: { status: attached ? 'ATTACHED' : 'IMPORTED' },
    });
    await this.audit.record({
      action: attached ? 'scanner.import.attached' : 'scanner.import.case_created',
      entityType: 'ScannerImport',
      entityId: imp.id,
      actorUserId: userId,
      onBehalfOfOrgId: orgId,
      after: { caseId, connector: imp.connector, externalId: imp.externalId },
    });
    return this.importDto(done, true);
  }

  private async copyFiles(
    imp: ScannerImport & { connection: ScannerConnection },
    caseId: string,
    actor: string,
  ): Promise<void> {
    const c = await this.prisma.case.findUniqueOrThrow({
      where: { id: caseId },
      select: {
        id: true,
        reference: true,
        organizationId: true,
        caseType: { select: { inputs: true } },
      },
    });
    const allowed = (await this.settings.get('files.allowedExtensions')).input;
    const used = new Map<string, number>();
    for (const f of await this.prisma.caseFile.findMany({
      where: { caseId, deletedAt: null, uploadStatus: 'UPLOADED', slot: { not: null } },
      select: { slot: true },
    }))
      used.set(f.slot!, (used.get(f.slot!) ?? 0) + 1);
    const files = imp.files as StagedFile[];
    const connector = this.registry.get(imp.connector as ScannerConnectorCode);
    const ctx = {
      externalAccountId: imp.connection.externalAccountId,
      credentials: this.open(imp.connection),
      cursor: imp.connection.cursor,
    };
    const order: ExternalOrder = {
      externalId: imp.externalId,
      files: files.map(({ externalFileId, name, kind, sizeBytes }) => ({
        externalFileId,
        name,
        kind,
        sizeBytes,
      })),
    };
    for (const [n, sf] of files.entries()) {
      if (sf.fileId) continue; // resumed import: already copied
      const ext = extensionOf(sf.name) ?? '';
      if (!allowed.includes(ext)) continue;
      let fetched: FetchedFile;
      if (sf.stagedKey)
        fetched = {
          data: await this.storage.getObject(sf.stagedKey),
          contentType: 'application/octet-stream',
          fileName: sf.name,
        };
      else {
        if (!connector) throw new Error('connector unavailable');
        fetched = await connector.fetchFile(ctx, order, sf as ExternalScanFile);
      }
      const { slot, kind } = this.slotFor(c.caseType.inputs, sf.kind, used);
      const id = randomBytes(16).toString('hex');
      const key = buildStorageKey({
        organizationId: c.organizationId,
        caseId,
        area: 'originals',
        fileId: id,
        extension: ext,
      });
      await this.storage.putObject(key, fetched.data, fetched.contentType);
      const count = (await this.prisma.caseFile.count({ where: { caseId, kind } })) + 1;
      const row = await this.prisma.caseFile.create({
        data: {
          caseId,
          kind,
          slot,
          storageKey: key,
          originalName: sf.name,
          displayName: `${c.reference}_${(slot ?? kind).toLowerCase()}_${count}.${ext}`,
          contentType: fetched.contentType,
          sizeBytes: BigInt(fetched.data.length),
          sha256: createHash('sha256').update(fetched.data).digest('hex'),
          uploadStatus: 'UPLOADED',
          virusStatus: 'SKIPPED',
          processingStatus: 'READY',
          uploadedById: actor,
          isOriginal: true,
          meta: {
            source: 'SCANNER_CLOUD',
            connector: imp.connector,
            importId: imp.id,
          } as Prisma.InputJsonValue,
        },
      });
      files[n] = { ...sf, fileId: row.id };
      await this.prisma.scannerImport.update({
        where: { id: imp.id },
        data: { files: files as unknown as Prisma.InputJsonValue },
      });
      if (sf.stagedKey) await this.storage.delete(sf.stagedKey).catch(() => undefined);
      await this.analyses.afterUpload(row.id, kind, key, c.organizationId).catch(() => undefined);
    }
  }

  // ── share link / email-in ──────────────────────────────────────────

  private async pushOnlyConnection(
    userId: string,
    orgId: string,
    connector: ScannerConnectorCode = 'SHARE_LINK',
  ): Promise<ScannerConnection> {
    const existing = await this.prisma.scannerConnection.findFirst({
      where: { organizationId: orgId, connector, status: { not: 'DISCONNECTED' } },
    });
    if (existing) return existing;
    await this.connect(userId, orgId, { connector });
    return this.prisma.scannerConnection.findFirstOrThrow({
      where: { organizationId: orgId, connector, status: { not: 'DISCONNECTED' } },
    });
  }

  private stagingKey(orgId: string, importKey: string, n: number, ext: string): string {
    return `orgs/${orgId}/staging/${importKey}/${n}-${randomBytes(6).toString('hex')}.${ext}`;
  }

  async shareLinkImport(
    userId: string,
    access: AccessContext,
    orgId: string,
    body: ShareLinkImportRequest,
  ): Promise<ScannerImportDto> {
    await this.assertEnabled(orgId, 'SHARE_LINK');
    const conn = await this.pushOnlyConnection(userId, orgId);
    const t0 = Date.now();
    const externalId = `link:${createHash('sha256').update(body.url).digest('hex').slice(0, 32)}`;
    const dup = await this.prisma.scannerImport.findUnique({
      where: {
        organizationId_connector_externalId: {
          organizationId: orgId,
          connector: conn.connector,
          externalId,
        },
      },
    });
    if (dup) {
      await this.logPush(conn, 'SHARE_LINK', t0, {
        status: 'SUCCEEDED',
        found: 1,
        imported: 0,
        deduped: 1,
        error: null,
      });
      return body.caseId && !dup.caseId
        ? this.importToCase(userId, access, orgId, dup.id, { caseId: body.caseId })
        : this.importDto(dup, true);
    }
    const connector = this.connector('SHARE_LINK');
    let fetched: FetchedFile;
    try {
      fetched = await connector.fetchFile(
        { externalAccountId: conn.externalAccountId, credentials: {}, cursor: null },
        { externalId, files: [] },
        { externalFileId: body.url, name: 'link', kind: 'SCAN_ARCH', sizeBytes: null },
      );
    } catch (e) {
      const msg = e instanceof ShareLinkError ? e.message : 'Download failed';
      await this.logPush(conn, 'SHARE_LINK', t0, {
        status: 'FAILED',
        found: 1,
        imported: 0,
        deduped: 0,
        error: msg,
      });
      throw new AppError('UNPROCESSABLE', msg);
    }
    const ext = extensionOf(fetched.fileName) ?? '';
    const allowed = (await this.settings.get('files.allowedExtensions')).input;
    if (!allowed.includes(ext)) {
      await this.logPush(conn, 'SHARE_LINK', t0, {
        status: 'FAILED',
        found: 1,
        imported: 0,
        deduped: 0,
        error: `unsupported .${ext}`,
      });
      throw new AppError(
        'UNPROCESSABLE',
        `The link gave a .${ext || '?'} file. Allowed: ${allowed.join(', ').toUpperCase()}`,
      );
    }
    const stagedKey = this.stagingKey(orgId, externalId.replace(':', '-'), 0, ext);
    await this.storage.putObject(stagedKey, fetched.data, fetched.contentType);
    const staged: StagedFile[] = [
      {
        externalFileId: body.url,
        name: fetched.fileName,
        kind: kindForScanFile(fetched.fileName),
        sizeBytes: fetched.data.length,
        stagedKey,
      },
    ];
    const r = await this.upsertImport(
      conn,
      {
        externalId,
        title: body.title ?? `Shared link · ${fetched.fileName}`,
        scannedAt: new Date(),
        files: [],
      },
      staged,
    );
    await this.logPush(conn, 'SHARE_LINK', t0, {
      status: 'SUCCEEDED',
      found: 1,
      imported: r.created ? 1 : 0,
      deduped: r.created ? 0 : 1,
      error: null,
    });
    if (body.caseId) return this.importToCase(userId, access, orgId, r.id, { caseId: body.caseId });
    return this.importDto(
      await this.prisma.scannerImport.findUniqueOrThrow({ where: { id: r.id } }),
      true,
    );
  }

  private async logPush(
    conn: ScannerConnection,
    trigger: string,
    t0: number,
    r: SyncResult,
  ): Promise<void> {
    await this.prisma.integrationSyncLog.create({
      data: {
        connectionId: conn.id,
        organizationId: conn.organizationId,
        connector: conn.connector,
        trigger,
        status: r.status,
        found: r.found,
        imported: r.imported,
        deduped: r.deduped,
        error: r.error,
        durationMs: Date.now() - t0,
        finishedAt: new Date(),
      },
    });
    await this.prisma.scannerConnection.update({
      where: { id: conn.id },
      data: { lastSyncAt: new Date(), lastSyncStatus: r.status, lastError: r.error },
    });
  }

  /** Inbound-email webhook signature: hex HMAC-SHA256(raw body) in x-dd-signature. */
  verifyInboundSignature(raw: string, sig: string | undefined): boolean {
    const want = Buffer.from(
      createHmac('sha256', this.registry.webhookSecret).update(raw).digest('hex'),
    );
    const got = Buffer.from(sig ?? '');
    return got.length === want.length && timingSafeEqual(got, want);
  }

  async emailIn(
    token: string,
    payload: EmailInPayload,
  ): Promise<{ importId: string | null; deduped: boolean; files: number }> {
    const conn = await this.prisma.scannerConnection.findUnique({
      where: { inboundTokenHash: this.crypto.blindIndex(token, INBOUND_FIELD) },
    });
    if (!conn || conn.status === 'DISCONNECTED') throw new AppError('NOT_FOUND', 'Unknown address');
    const t0 = Date.now();
    const externalId = `email:${createHash('sha256').update(payload.messageId).digest('hex').slice(0, 32)}`;
    const allowed = (await this.settings.get('files.allowedExtensions')).input;
    const maxBytes = (await this.settings.get('files.rules')).maxFileBytes;
    const dup = await this.prisma.scannerImport.findUnique({
      where: {
        organizationId_connector_externalId: {
          organizationId: conn.organizationId,
          connector: conn.connector,
          externalId,
        },
      },
      select: { id: true },
    });
    if (dup) {
      await this.logPush(conn, 'EMAIL_IN', t0, {
        status: 'SUCCEEDED',
        found: 1,
        imported: 0,
        deduped: 1,
        error: null,
      });
      return { importId: dup.id, deduped: true, files: 0 };
    }
    const staged: StagedFile[] = [];
    for (const [n, a] of payload.attachments.entries()) {
      const ext = extensionOf(a.filename) ?? '';
      if (!allowed.includes(ext)) continue;
      const data = Buffer.from(a.contentBase64, 'base64');
      if (!data.length || data.length > maxBytes) continue;
      const stagedKey = this.stagingKey(conn.organizationId, externalId.replace(':', '-'), n, ext);
      await this.storage.putObject(stagedKey, data, a.contentType ?? 'application/octet-stream');
      staged.push({
        externalFileId: `${externalId}/${n}`,
        name: a.filename.replace(/[^\w.\- ]+/g, '_').slice(0, 120),
        kind: kindForScanFile(a.filename),
        sizeBytes: data.length,
        stagedKey,
      });
    }
    if (!staged.length) {
      await this.logPush(conn, 'EMAIL_IN', t0, {
        status: 'SKIPPED',
        found: 1,
        imported: 0,
        deduped: 0,
        error: 'no scan attachments',
      });
      return { importId: null, deduped: false, files: 0 };
    }
    // The subject can carry a patient name: keep it only as the encrypted patientRef.
    const r = await this.upsertImport(
      conn,
      {
        externalId,
        patientRef: payload.subject?.slice(0, 64) ?? null,
        title: `Email · ${staged.length} file${staged.length === 1 ? '' : 's'}`,
        scannedAt: new Date(),
        files: [],
      },
      staged,
    );
    await this.logPush(conn, 'EMAIL_IN', t0, {
      status: 'SUCCEEDED',
      found: 1,
      imported: 1,
      deduped: 0,
      error: null,
    });
    return { importId: r.id, deduped: !r.created, files: staged.length };
  }

  // ── vendor webhooks ────────────────────────────────────────────────

  async webhook(
    code: ScannerConnectorCode,
    headers: Record<string, string | undefined>,
    raw: string,
    body: unknown,
  ): Promise<{ queued: number }> {
    const c = this.registry.get(code);
    if (!c?.verifyWebhook || !c.parseWebhook || !c.isConfigured())
      throw new AppError('NOT_FOUND', 'No webhook for this connector');
    if (!c.verifyWebhook(headers, raw)) throw new AppError('UNAUTHENTICATED', 'Bad signature');
    let queued = 0;
    for (const ev of c.parseWebhook(body)) {
      const conns = await this.prisma.scannerConnection.findMany({
        where: {
          connector: code,
          externalAccountId: ev.externalAccountId,
          status: { in: ['ACTIVE', 'ERROR'] },
        },
        select: { id: true },
      });
      for (const conn of conns) {
        await this.enqueueSync(conn.id, 'WEBHOOK');
        queued++;
      }
    }
    return { queued };
  }

  // ── push back ──────────────────────────────────────────────────────

  async pushBack(userId: string, orgId: string, importId: string): Promise<ScannerImportDto> {
    const imp = await this.prisma.scannerImport.findFirst({
      where: { id: importId, organizationId: orgId },
      include: { connection: true },
    });
    if (!imp?.caseId) throw new AppError('NOT_FOUND', 'Import not linked to a case');
    const c = this.registry.get(imp.connector as ScannerConnectorCode);
    if (!c?.pushDesign || !c.info.supportsPushBack)
      throw new AppError('PRECONDITION_FAILED', 'This scanner cloud does not accept designs back');
    const kase = await this.prisma.case.findUniqueOrThrow({
      where: { id: imp.caseId },
      select: { status: true, approvedVersionId: true },
    });
    if (!['PAID', 'FILES_RELEASED', 'COMPLETED'].includes(kase.status) || !kase.approvedVersionId)
      throw new AppError(
        'PRECONDITION_FAILED',
        'Final files are sent back after they are released',
      );
    const outs = await this.prisma.caseFile.findMany({
      where: {
        caseId: imp.caseId,
        designVersionId: kase.approvedVersionId,
        deletedAt: null,
        uploadStatus: 'UPLOADED',
        kind: { startsWith: 'OUTPUT_' },
      },
    });
    const files: FetchedFile[] = [];
    for (const f of outs)
      files.push({
        data: await this.storage.getObject(f.storageKey),
        contentType: f.contentType ?? 'application/octet-stream',
        fileName: f.displayName,
      });
    await c.pushDesign(
      {
        externalAccountId: imp.connection.externalAccountId,
        credentials: this.open(imp.connection),
        cursor: imp.connection.cursor,
      },
      imp.externalId,
      files,
    );
    const u = await this.prisma.scannerImport.update({
      where: { id: imp.id },
      data: { pushedBackAt: new Date() },
    });
    await this.audit.record({
      action: 'scanner.design.pushed_back',
      entityType: 'ScannerImport',
      entityId: imp.id,
      actorUserId: userId,
      onBehalfOfOrgId: orgId,
      after: { files: files.length },
    });
    return this.importDto(u, true);
  }

  // ── admin ──────────────────────────────────────────────────────────

  async adminOverview(): Promise<AdminIntegrationsOverview> {
    const s = await this.settings.get('integrations.scanners');
    const [rows, importsLast7d, failedSyncsLast24h] = await Promise.all([
      this.prisma.scannerConnection.findMany({
        where: { status: { not: 'DISCONNECTED' } },
        include: {
          organization: { select: { displayName: true } },
          _count: { select: { imports: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
      this.prisma.scannerImport.count({
        where: { createdAt: { gte: new Date(Date.now() - 7 * 86_400_000) } },
      }),
      this.prisma.integrationSyncLog.count({
        where: { status: 'FAILED', startedAt: { gte: new Date(Date.now() - 86_400_000) } },
      }),
    ]);
    return {
      connectors: await this.connectorInfos(),
      settings: {
        pollEnabled: s.pollEnabled,
        autoCreateDraft: s.autoCreateDraft,
        defaultCaseTypeCode: s.defaultCaseTypeCode,
        defaultTierCode: s.defaultTierCode,
        maxPerSync: s.maxPerSync,
      },
      connections: rows.map((r) => ({
        ...this.connDto(r),
        organizationName: r.organization.displayName,
      })),
      totals: { connections: rows.length, importsLast7d, failedSyncsLast24h },
    };
  }

  async adminUpdate(
    userId: string,
    perms: ReadonlySet<string>,
    patch: UpdateConnectorRequest,
  ): Promise<AdminIntegrationsOverview> {
    const s = await this.settings.get('integrations.scanners');
    if (
      patch.defaultCaseTypeCode &&
      !(await this.prisma.caseType.findFirst({
        where: { code: patch.defaultCaseTypeCode },
        select: { id: true },
      }))
    )
      throw new AppError('VALIDATION_FAILED', `Unknown case type ${patch.defaultCaseTypeCode}`, [
        { path: 'defaultCaseTypeCode', message: 'Unknown case type' },
      ]);
    if (
      patch.defaultTierCode &&
      !(await this.prisma.turnaroundTier.findFirst({
        where: { code: patch.defaultTierCode },
        select: { id: true },
      }))
    )
      throw new AppError('VALIDATION_FAILED', `Unknown tier ${patch.defaultTierCode}`, [
        { path: 'defaultTierCode', message: 'Unknown tier' },
      ]);
    const value = {
      ...s,
      connectors: patch.connector
        ? { ...s.connectors, [patch.connector]: patch.enabled ?? false }
        : s.connectors,
      ...(patch.pollEnabled !== undefined ? { pollEnabled: patch.pollEnabled } : {}),
      ...(patch.autoCreateDraft !== undefined ? { autoCreateDraft: patch.autoCreateDraft } : {}),
      ...(patch.defaultCaseTypeCode !== undefined
        ? { defaultCaseTypeCode: patch.defaultCaseTypeCode }
        : {}),
      ...(patch.defaultTierCode !== undefined ? { defaultTierCode: patch.defaultTierCode } : {}),
      ...(patch.maxPerSync !== undefined ? { maxPerSync: patch.maxPerSync } : {}),
    };
    await this.adminSettings.putSetting(userId, perms, 'integrations.scanners', {
      scopeType: 'GLOBAL',
      value,
    } as never);
    return this.adminOverview();
  }

  async syncLogs(q: {
    connector?: string;
    status?: string;
    cursor?: string;
    limit: number;
  }): Promise<Paginated<IntegrationSyncLogDto>> {
    const rows = await this.prisma.integrationSyncLog.findMany({
      where: {
        ...(q.connector ? { connector: q.connector } : {}),
        ...(q.status ? { status: q.status } : {}),
      },
      orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
      take: q.limit + 1,
      ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}),
    });
    const page = rows.slice(0, q.limit);
    const orgIds = [...new Set(page.map((r) => r.organizationId).filter((x): x is string => !!x))];
    const orgs = new Map(
      (
        await this.prisma.organization.findMany({
          where: { id: { in: orgIds } },
          select: { id: true, displayName: true },
        })
      ).map((o) => [o.id, o.displayName]),
    );
    return {
      items: page.map((r) => ({
        id: r.id,
        connectionId: r.connectionId,
        organizationId: r.organizationId,
        organizationName: r.organizationId ? (orgs.get(r.organizationId) ?? null) : null,
        connector: r.connector,
        trigger: r.trigger,
        status: r.status,
        found: r.found,
        imported: r.imported,
        deduped: r.deduped,
        error: r.error,
        durationMs: r.durationMs,
        startedAt: r.startedAt.toISOString(),
      })),
      nextCursor: rows.length > q.limit ? page[page.length - 1]!.id : null,
    };
  }

  async adminSync(id: string): Promise<SyncResult> {
    const c = await this.prisma.scannerConnection.findUnique({ where: { id } });
    if (!c) throw new AppError('NOT_FOUND', 'Connection not found');
    return this.sync(id, 'MANUAL');
  }
}
