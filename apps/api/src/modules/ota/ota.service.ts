/**
 * Self-hosted Expo Updates server + native version gate (ported from the earlier app
 * app/api/updates/manifest, app/api/app/version-check, admin-ota and
 * admin-app-version). Releases are content-addressed files in Storage; the
 * manifest points at /v1/updates/assets/:id which redirects to a fresh signed
 * URL (works with R2 and the local driver). Rollout is a sticky canary:
 * devices with rollout-bucket < percent get the release.
 */
import { Inject, Injectable } from '@nestjs/common';
import {
  type AppVersionGate,
  type OtaRelease,
  type OtaReleaseAsset,
  type Prisma,
} from '@prisma/client';
import {
  type AppVersionGateDto,
  type CreateOtaReleaseRequestSchema,
  type OtaAssetPresignResponse,
  type OtaReleaseDto,
  type PutAppVersionGateRequestSchema,
  rollbackTarget,
  type VersionCheckResult,
} from '@dd/shared';
import { type z } from 'zod';
import { AppError } from '../../common/app-error';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { PRISMA, type Db } from '../../db/prisma.module';
import { STORAGE, type Storage } from '../../infra/storage/storage';
import { AuditService } from '../audit/audit.service';
import { SettingsService } from '../config-centre/settings.service';
import {
  buildMultipart,
  createSigner,
  deterministicBucket,
  loadPrivateKey,
  type MultipartPart,
  type OtaSigner,
  parseRolloutBucket,
  pickActiveRelease,
} from './ota-signing';

type ReleaseWithAssets = OtaRelease & { assets: OtaReleaseAsset[] };

export interface ManifestResult {
  status: number;
  headers: Record<string, string>;
  body: string;
}

const OTA_HEADERS = {
  'expo-protocol-version': '1',
  'expo-sfv-version': '0',
  'cache-control': 'private, max-age=0',
};

@Injectable()
export class OtaService {
  private signer: OtaSigner;

  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    @Inject(STORAGE) private readonly storage: Storage,
    @Inject(APP_CONFIG) config: AppConfig,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
  ) {
    this.signer = createSigner(loadPrivateKey(config), config.EXPO_OTA_KEY_ID);
  }

  get signingConfigured(): boolean {
    return this.signer.configured;
  }

  // ── manifest (public) ─────────────────────────────────────────────

  manifestJson(r: ReleaseWithAssets, assetBase: string): Record<string, unknown> {
    const url = (a: OtaReleaseAsset) => `${assetBase}/v1/updates/assets/${a.id}`;
    const launch = r.assets.find((a) => a.isLaunchAsset);
    if (!launch) throw new AppError('INTERNAL', 'Release has no launch asset');
    return {
      id: r.id,
      createdAt: (r.publishedAt ?? r.createdAt).toISOString(),
      runtimeVersion: r.runtimeVersion,
      launchAsset: {
        key: launch.key,
        contentType: launch.contentType,
        url: url(launch),
        hash: launch.hash,
        fileExtension: '.bundle',
      },
      assets: r.assets
        .filter((a) => !a.isLaunchAsset)
        .map((a) => ({
          key: a.key,
          contentType: a.contentType,
          url: url(a),
          hash: a.hash,
          fileExtension: a.fileExtension,
        })),
      metadata: (r.metadata as Record<string, unknown> | null) ?? {},
      extra: { ...((r.extra as Record<string, unknown> | null) ?? {}), otaBuildNumber: r.sequence },
    };
  }

  private respond(parts: MultipartPart[], expectSignature: boolean): ManifestResult {
    if (expectSignature && !this.signer.configured)
      return {
        status: 503,
        headers: { 'content-type': 'text/plain' },
        body: 'Code signing is not configured on this server',
      };
    const { body, contentType } = buildMultipart(parts, this.signer);
    return { status: 200, headers: { ...OTA_HEADERS, 'content-type': contentType }, body };
  }

  private noUpdate(protocolVersion: number, expectSignature: boolean): ManifestResult {
    if (protocolVersion < 1) return this.respond([], expectSignature);
    return this.respond(
      [{ name: 'directive', body: JSON.stringify({ type: 'noUpdateAvailable' }), sign: true }],
      expectSignature,
    );
  }

  async manifest(
    h: Record<string, string | undefined>,
    query: Record<string, string | undefined>,
    assetBase: string,
  ): Promise<ManifestResult> {
    const protocolVersion = Number.parseInt(h['expo-protocol-version'] ?? '0', 10) || 0;
    const platform = h['expo-platform'] ?? query.platform;
    const runtimeVersion =
      h['expo-runtime-version'] ?? query['runtime-version'] ?? query.runtimeVersion;
    const channel = h['expo-channel-name'] ?? query.channel ?? 'production';
    const currentUpdateId = h['expo-current-update-id'];
    const embeddedUpdateId = h['expo-embedded-update-id'];
    const expectSignature = Boolean(h['expo-expect-signature']);
    if (platform !== 'ios' && platform !== 'android')
      return {
        status: 400,
        headers: { 'content-type': 'text/plain' },
        body: 'Invalid or missing expo-platform',
      };
    if (!runtimeVersion)
      return {
        status: 400,
        headers: { 'content-type': 'text/plain' },
        body: 'Missing expo-runtime-version',
      };
    const channels = await this.settings.get('ota.channels');
    if (!channels.includes(channel)) return this.noUpdate(protocolVersion, expectSignature);

    const bucket =
      parseRolloutBucket(h['expo-extra-params']) ??
      deterministicBucket(currentUpdateId ?? embeddedUpdateId ?? 'anon');
    const candidates = await this.prisma.otaRelease.findMany({
      where: { channel, platform, runtimeVersion, status: 'PUBLISHED' },
      orderBy: [{ sequence: 'desc' }],
      include: { assets: true },
      take: 20,
    });
    const active = pickActiveRelease(candidates, bucket);
    if (!active) return this.noUpdate(protocolVersion, expectSignature);

    if (active.kind === 'ROLLBACK') {
      if (protocolVersion < 1)
        return {
          status: 400,
          headers: { 'content-type': 'text/plain' },
          body: 'Rollback requires protocol version 1',
        };
      if (currentUpdateId && embeddedUpdateId && currentUpdateId === embeddedUpdateId)
        return this.noUpdate(protocolVersion, expectSignature);
      const directive = JSON.stringify({
        type: 'rollBackToEmbedded',
        parameters: { commitTime: (active.publishedAt ?? active.createdAt).toISOString() },
      });
      return this.respond([{ name: 'directive', body: directive, sign: true }], expectSignature);
    }
    if (currentUpdateId && currentUpdateId === active.id)
      return this.noUpdate(protocolVersion, expectSignature);
    return this.respond(
      [
        {
          name: 'manifest',
          body: JSON.stringify(this.manifestJson(active, assetBase)),
          sign: true,
        },
      ],
      expectSignature,
    );
  }

  /** Redirect target for a manifest asset (fresh signed URL, long enough for slow downloads). */
  async assetUrl(assetId: string): Promise<string> {
    const a = await this.prisma.otaReleaseAsset.findUnique({
      where: { id: assetId },
      include: { release: { select: { status: true } } },
    });
    if (!a || a.release.status === 'DRAFT') throw new AppError('NOT_FOUND', 'Not found');
    return this.storage.presignGet({ key: a.storageKey, expiresInSeconds: 3600 });
  }

  // ── version check (public) ────────────────────────────────────────

  async versionCheck(q: {
    platform: 'ios' | 'android';
    channel: string;
    build: number;
    runtimeVersion?: string;
    ota?: number;
  }): Promise<VersionCheckResult> {
    const gate = await this.prisma.appVersionGate.findUnique({
      where: { platform_channel: { platform: q.platform, channel: q.channel } },
    });
    const native = gate
      ? {
          currentBuild: q.build,
          latestBuild: gate.latestBuild,
          latestVersionName: gate.latestVersionName ?? '',
          minSupportedBuild: gate.minSupportedBuild,
          // An uploaded-but-in-review build is not downloadable: only prompt when live (the earlier app rule).
          updateAvailable: gate.latestIsLive && q.build < gate.latestBuild,
          // Only force when the build is known AND below the floor.
          forced: q.build > 0 && q.build < gate.minSupportedBuild,
          storeUrl: gate.storeUrl ?? '',
          message: gate.message,
        }
      : {
          currentBuild: q.build,
          latestBuild: q.build,
          latestVersionName: '',
          minSupportedBuild: 0,
          updateAvailable: false,
          forced: false,
          storeUrl: '',
          message: null,
        };
    let ota = { latestSequence: 0, available: false };
    if (q.runtimeVersion) {
      const latest = await this.prisma.otaRelease.findFirst({
        where: {
          platform: q.platform,
          channel: q.channel,
          runtimeVersion: q.runtimeVersion,
          status: 'PUBLISHED',
          kind: 'UPDATE',
        },
        orderBy: { sequence: 'desc' },
        select: { sequence: true },
      });
      if (latest)
        ota = { latestSequence: latest.sequence, available: latest.sequence > (q.ota ?? 0) };
    }
    return {
      status: native.forced ? 'force' : native.updateAvailable ? 'soft' : 'ok',
      native,
      ota,
    };
  }

  // ── admin: gates ──────────────────────────────────────────────────

  private gateDto(g: AppVersionGate): AppVersionGateDto {
    return {
      id: g.id,
      platform: g.platform as AppVersionGateDto['platform'],
      channel: g.channel,
      latestBuild: g.latestBuild,
      latestVersionName: g.latestVersionName,
      latestIsLive: g.latestIsLive,
      liveConfirmedAt: g.liveConfirmedAt?.toISOString() ?? null,
      minSupportedBuild: g.minSupportedBuild,
      storeUrl: g.storeUrl,
      message: g.message,
      updatedAt: g.updatedAt.toISOString(),
    };
  }

  async gates(): Promise<AppVersionGateDto[]> {
    return (
      await this.prisma.appVersionGate.findMany({
        orderBy: [{ channel: 'asc' }, { platform: 'asc' }],
      })
    ).map((g) => this.gateDto(g));
  }

  /** the earlier app rules: min <= latestBuild; can't force unless the latest build is live; not-live resets min to 0. */
  async putGate(
    actorId: string,
    platform: 'ios' | 'android',
    body: z.output<typeof PutAppVersionGateRequestSchema>,
  ): Promise<AppVersionGateDto> {
    let min = body.minSupportedBuild;
    if (min > body.latestBuild)
      throw new AppError('VALIDATION_FAILED', 'minSupportedBuild cannot exceed latestBuild', [
        { path: 'minSupportedBuild', message: '<= latestBuild' },
      ]);
    if (!body.latestIsLive) min = 0;
    if (min > 0 && !body.storeUrl)
      throw new AppError('VALIDATION_FAILED', 'A store URL is required to force an update', [
        { path: 'storeUrl', message: 'Required' },
      ]);
    const before = await this.prisma.appVersionGate.findUnique({
      where: { platform_channel: { platform, channel: body.channel } },
    });
    const data = {
      latestBuild: body.latestBuild,
      latestVersionName: body.latestVersionName,
      latestIsLive: body.latestIsLive,
      liveConfirmedAt: body.latestIsLive
        ? before?.latestIsLive && before.latestBuild === body.latestBuild
          ? before.liveConfirmedAt
          : new Date()
        : null,
      minSupportedBuild: min,
      storeUrl: body.storeUrl,
      message: body.message,
      updatedById: actorId,
    };
    const g = await this.prisma.appVersionGate.upsert({
      where: { platform_channel: { platform, channel: body.channel } },
      create: { platform, channel: body.channel, ...data },
      update: data,
    });
    await this.audit.record({
      action: 'ota.version_gate.updated',
      entityType: 'AppVersionGate',
      entityId: g.id,
      actorUserId: actorId,
      before: before ? this.gateDto(before) : null,
      after: this.gateDto(g),
      reason: body.reason ?? null,
    });
    return this.gateDto(g);
  }

  // ── admin: releases ───────────────────────────────────────────────

  private dto(r: OtaRelease & { _count?: { assets: number }; assets?: unknown[] }): OtaReleaseDto {
    return {
      id: r.id,
      channel: r.channel,
      runtimeVersion: r.runtimeVersion,
      platform: r.platform as OtaReleaseDto['platform'],
      kind: r.kind as OtaReleaseDto['kind'],
      status: r.status as OtaReleaseDto['status'],
      rolloutPercent: r.rolloutPercent,
      sequence: r.sequence,
      message: r.message,
      gitCommit: r.gitCommit,
      assetCount: r._count?.assets ?? r.assets?.length ?? 0,
      publishedAt: r.publishedAt?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
      restoredFrom: restoredFrom(r),
    };
  }

  async releases(q: {
    channel?: string;
    platform?: string;
    runtimeVersion?: string;
    limit: number;
  }): Promise<OtaReleaseDto[]> {
    const rows = await this.prisma.otaRelease.findMany({
      where: {
        ...(q.channel ? { channel: q.channel } : {}),
        ...(q.platform ? { platform: q.platform } : {}),
        ...(q.runtimeVersion ? { runtimeVersion: q.runtimeVersion } : {}),
      },
      include: { _count: { select: { assets: true } } },
      orderBy: [{ createdAt: 'desc' }],
      take: q.limit,
    });
    return rows.map((r) => this.dto(r));
  }

  async presignAssets(
    files: { sha256Hex: string; contentType: string; fileExtension: string }[],
  ): Promise<OtaAssetPresignResponse> {
    const out: OtaAssetPresignResponse['files'] = [];
    for (const f of files) {
      const ext =
        f.fileExtension
          .replace(/^\./, '')
          .replace(/[^A-Za-z0-9]/g, '')
          .slice(0, 10) || 'bin';
      const key = `ota/assets/${f.sha256Hex}.${ext}`;
      const exists = await this.storage.head(key);
      out.push({
        sha256Hex: f.sha256Hex,
        storageKey: key,
        uploadUrl: exists
          ? null
          : await this.storage.presignPut({
              key,
              contentType: f.contentType,
              expiresInSeconds: 3600,
            }),
        headers: { 'content-type': f.contentType },
      });
    }
    return { files: out };
  }

  async createRelease(
    actorId: string,
    body: z.output<typeof CreateOtaReleaseRequestSchema>,
  ): Promise<OtaReleaseDto> {
    if (body.kind === 'UPDATE') {
      const launch = body.assets.filter((a) => a.isLaunchAsset);
      if (launch.length !== 1)
        throw new AppError(
          'VALIDATION_FAILED',
          'An UPDATE needs exactly one launch asset (the JS bundle)',
        );
      for (const a of body.assets)
        if (!a.storageKey.startsWith('ota/assets/') || !(await this.storage.head(a.storageKey)))
          throw new AppError('UNPROCESSABLE', `Asset not uploaded: ${a.storageKey}`);
    } else if (body.assets.length) {
      throw new AppError('VALIDATION_FAILED', 'A ROLLBACK release has no assets');
    }
    const slot = {
      channel: body.channel,
      platform: body.platform,
      runtimeVersion: body.runtimeVersion,
    };
    const r = await this.prisma.$transaction(async (tx) => {
      const last = await tx.otaRelease.findFirst({
        where: slot,
        orderBy: { sequence: 'desc' },
        select: { sequence: true },
      });
      if (body.publish)
        await tx.otaRelease.updateMany({
          where: { ...slot, status: 'PUBLISHED' },
          data: { status: 'ARCHIVED', archivedAt: new Date() },
        });
      return tx.otaRelease.create({
        data: {
          ...slot,
          kind: body.kind,
          status: body.publish ? 'PUBLISHED' : 'DRAFT',
          rolloutPercent: body.publish ? body.rolloutPercent : body.rolloutPercent,
          sequence: (last?.sequence ?? 0) + 1,
          metadata: (body.metadata ?? {}) as Prisma.InputJsonValue,
          extra: (body.extra ?? {}) as Prisma.InputJsonValue,
          message: body.message ?? null,
          gitCommit: body.gitCommit ?? null,
          createdById: actorId,
          publishedById: body.publish ? actorId : null,
          publishedAt: body.publish ? new Date() : null,
          assets: { create: body.assets.map((a) => ({ ...a })) },
        },
        include: { _count: { select: { assets: true } } },
      });
    });
    await this.audit.record({
      action: body.publish ? 'ota.release.published' : 'ota.release.created',
      entityType: 'OtaRelease',
      entityId: r.id,
      actorUserId: actorId,
      after: { ...slot, kind: r.kind, sequence: r.sequence, rolloutPercent: r.rolloutPercent },
    });
    return this.dto(r);
  }

  private async release(id: string): Promise<OtaRelease> {
    const r = await this.prisma.otaRelease.findUnique({ where: { id } }).catch(() => null);
    if (!r) throw new AppError('NOT_FOUND', 'Release not found');
    return r;
  }

  /** Make a DRAFT live at percent (archives the other live release in the slot; refuses archived/older). */
  async rollout(
    actorId: string,
    id: string,
    percent: number,
    reason?: string,
  ): Promise<OtaReleaseDto> {
    const r = await this.release(id);
    if (r.status === 'ARCHIVED')
      throw new AppError(
        'PRECONDITION_FAILED',
        'Archived releases cannot be rolled out — use rollback',
      );
    const slot = { channel: r.channel, platform: r.platform, runtimeVersion: r.runtimeVersion };
    const live = await this.prisma.otaRelease.findFirst({
      where: { ...slot, status: 'PUBLISHED', id: { not: r.id } },
      orderBy: { sequence: 'desc' },
    });
    if (live && live.sequence > r.sequence)
      throw new AppError(
        'PRECONDITION_FAILED',
        `A newer release (#${live.sequence}) is live — use rollback to go back`,
      );
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.otaRelease.updateMany({
        where: { ...slot, status: 'PUBLISHED', id: { not: r.id } },
        data: { status: 'ARCHIVED', archivedAt: new Date() },
      });
      return tx.otaRelease.update({
        where: { id: r.id },
        data: {
          status: 'PUBLISHED',
          rolloutPercent: percent,
          publishedAt: r.publishedAt ?? new Date(),
          publishedById: actorId,
        },
        include: { _count: { select: { assets: true } } },
      });
    });
    await this.audit.record({
      action: 'ota.release.rolled_out',
      entityType: 'OtaRelease',
      entityId: r.id,
      actorUserId: actorId,
      before: { status: r.status, rolloutPercent: r.rolloutPercent },
      after: { rolloutPercent: percent },
      reason: reason ?? null,
    });
    return this.dto(updated);
  }

  async setPercent(
    actorId: string,
    id: string,
    percent: number,
    reason?: string,
  ): Promise<OtaReleaseDto> {
    const r = await this.release(id);
    if (r.status !== 'PUBLISHED')
      throw new AppError('PRECONDITION_FAILED', 'Only a live release can change its rollout');
    const updated = await this.prisma.otaRelease.update({
      where: { id },
      data: { rolloutPercent: percent },
      include: { _count: { select: { assets: true } } },
    });
    await this.audit.record({
      action: 'ota.release.percent',
      entityType: 'OtaRelease',
      entityId: id,
      actorUserId: actorId,
      before: { rolloutPercent: r.rolloutPercent },
      after: { rolloutPercent: percent },
      reason: reason ?? null,
    });
    return this.dto(updated);
  }

  /** Retire a release (DRAFT or PUBLISHED) so the manifest never serves it again. */
  async archive(actorId: string, id: string, reason?: string): Promise<OtaReleaseDto> {
    const r = await this.release(id);
    if (r.status === 'ARCHIVED') throw new AppError('PRECONDITION_FAILED', 'Already archived');
    const updated = await this.prisma.otaRelease.update({
      where: { id },
      data: { status: 'ARCHIVED', archivedAt: new Date() },
      include: { _count: { select: { assets: true } } },
    });
    await this.audit.record({
      action: 'ota.release.archived',
      entityType: 'OtaRelease',
      entityId: id,
      actorUserId: actorId,
      before: { status: r.status, rolloutPercent: r.rolloutPercent },
      reason: reason ?? null,
    });
    return this.dto(updated);
  }

  /**
   * Undo the live release for every phone. Phones only move to an update that is
   * newer than the one they run and skip ids they already have, so the good
   * version goes out again as a NEW release (copy, same files). With no earlier
   * update, phones are told to return to the build from the store.
   */
  async rollback(
    actorId: string,
    slot: { channel: string; platform: string; runtimeVersion: string },
    reason?: string,
  ): Promise<OtaReleaseDto> {
    const { live, prev, created } = await this.prisma.$transaction(async (tx) => {
      const rows = (
        await tx.otaRelease.findMany({ where: slot, orderBy: { sequence: 'desc' } })
      ).map((r) => ({ ...r, restoredFrom: restoredFrom(r) }));
      const live = rows.find((r) => r.status === 'PUBLISHED');
      if (!live) throw new AppError('PRECONDITION_FAILED', 'Nothing is live in this slot');
      if (live.kind === 'ROLLBACK' && live.restoredFrom === 0)
        throw new AppError('PRECONDITION_FAILED', 'Phones are already back on the store build');
      const prev = rollbackTarget(rows, live);
      const assets = prev
        ? await tx.otaReleaseAsset.findMany({ where: { releaseId: prev.id } })
        : [];
      const now = new Date();
      await tx.otaRelease.updateMany({
        where: { ...slot, status: 'PUBLISHED' },
        data: { status: 'ARCHIVED', archivedAt: now },
      });
      const created = await tx.otaRelease.create({
        data: {
          ...slot,
          kind: prev ? 'UPDATE' : 'ROLLBACK',
          status: 'PUBLISHED',
          rolloutPercent: 100,
          sequence: rows[0]!.sequence + 1,
          metadata: (prev?.metadata ?? {}) as Prisma.InputJsonValue,
          extra: {
            ...((prev?.extra as Record<string, unknown> | null) ?? {}),
            restoredFrom: prev ? (prev.restoredFrom ?? prev.sequence) : 0,
          } as Prisma.InputJsonValue,
          message: (prev
            ? `Back to #${prev.sequence}${prev.message ? `: ${prev.message}` : ''}`
            : 'Back to the store build'
          ).slice(0, 500),
          gitCommit: prev?.gitCommit ?? null,
          createdById: actorId,
          publishedById: actorId,
          publishedAt: now,
          assets: {
            create: assets.map(({ id: _id, releaseId: _releaseId, ...a }) => a),
          },
        },
        include: { _count: { select: { assets: true } } },
      });
      return { live, prev, created };
    });
    await this.audit.record({
      action: 'ota.release.rolled_back',
      entityType: 'OtaRelease',
      entityId: live.id,
      actorUserId: actorId,
      after: { release: created.id, sequence: created.sequence, restored: prev?.id ?? null },
      reason: reason ?? null,
    });
    return this.dto(created);
  }
}

/** Sequence a restored copy came from (0 = store build); null for ordinary releases. */
function restoredFrom(r: { extra: unknown }): number | null {
  const v = (r.extra as { restoredFrom?: unknown } | null)?.restoredFrom;
  return typeof v === 'number' ? v : null;
}
