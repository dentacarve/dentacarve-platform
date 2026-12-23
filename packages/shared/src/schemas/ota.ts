/** Mobile OTA (expo-updates server) + native version gate (ported from the earlier app). */
import { z } from 'zod';

export const OtaPlatformSchema = z.enum(['ios', 'android']);
export type OtaPlatform = z.infer<typeof OtaPlatformSchema>;

/** GET /v1/app/version-check (public). Accepts the earlier app names and the brief's aliases. */
export const VersionCheckQuerySchema = z
  .object({
    platform: OtaPlatformSchema,
    channel: z.string().max(40).default('production'),
    /** Native build number (the earlier app: build; alias buildNumber). */
    build: z.coerce.number().int().nonnegative().optional(),
    buildNumber: z.coerce.number().int().nonnegative().optional(),
    /** Native version name, e.g. 1.4.0 (informational). */
    nativeVersion: z.string().max(40).optional(),
    runtimeVersion: z.string().max(80).optional(),
    /** OTA sequence the app is running (otaBuildNumber). */
    ota: z.coerce.number().int().nonnegative().optional(),
  })
  .transform((q) => ({ ...q, build: q.build ?? q.buildNumber ?? 0 }));
export type VersionCheckQuery = z.input<typeof VersionCheckQuerySchema>;

export const VersionCheckResultSchema = z.object({
  /** ok = up to date; soft = newer build in the store; force = below the minimum supported build. */
  status: z.enum(['ok', 'soft', 'force']),
  native: z.object({
    currentBuild: z.number().int(),
    latestBuild: z.number().int(),
    latestVersionName: z.string(),
    minSupportedBuild: z.number().int(),
    updateAvailable: z.boolean(),
    forced: z.boolean(),
    storeUrl: z.string(),
    message: z.string().nullable(),
  }),
  ota: z.object({ latestSequence: z.number().int(), available: z.boolean() }),
});
export type VersionCheckResult = z.infer<typeof VersionCheckResultSchema>;

export const AppVersionGateDtoSchema = z.object({
  id: z.string(),
  platform: OtaPlatformSchema,
  channel: z.string(),
  latestBuild: z.number().int(),
  latestVersionName: z.string().nullable(),
  latestIsLive: z.boolean(),
  liveConfirmedAt: z.string().datetime().nullable(),
  minSupportedBuild: z.number().int(),
  storeUrl: z.string().nullable(),
  message: z.string().nullable(),
  updatedAt: z.string().datetime(),
});
export type AppVersionGateDto = z.infer<typeof AppVersionGateDtoSchema>;

/** PUT /v1/admin/app-versions/:platform — the earlier app admin-app-version rules apply. */
export const PutAppVersionGateRequestSchema = z.object({
  channel: z.string().max(40).default('production'),
  latestBuild: z.number().int().nonnegative(),
  latestVersionName: z.string().max(40).nullable().default(null),
  latestIsLive: z.boolean().default(false),
  minSupportedBuild: z.number().int().nonnegative().default(0),
  storeUrl: z.string().url().nullable().default(null),
  message: z.string().max(300).nullable().default(null),
  reason: z.string().max(500).optional(),
});
export type PutAppVersionGateRequest = z.input<typeof PutAppVersionGateRequestSchema>;

export const OtaAssetInputSchema = z.object({
  /** Storage key of the uploaded file (content-addressed). */
  storageKey: z.string().min(1).max(400),
  /** base64url(sha256(file)). */
  hash: z.string().min(10).max(100),
  /** md5 hex of the file. */
  key: z.string().regex(/^[a-f0-9]{32}$/),
  contentType: z.string().max(100),
  fileExtension: z.string().max(20),
  isLaunchAsset: z.boolean().default(false),
  sizeBytes: z.number().int().nonnegative().optional(),
});
export type OtaAssetInput = z.input<typeof OtaAssetInputSchema>;

export const CreateOtaReleaseRequestSchema = z.object({
  channel: z.string().max(40).default('production'),
  runtimeVersion: z.string().min(1).max(80),
  platform: OtaPlatformSchema,
  kind: z.enum(['UPDATE', 'ROLLBACK']).default('UPDATE'),
  message: z.string().max(500).optional(),
  gitCommit: z.string().max(64).optional(),
  metadata: z.record(z.unknown()).optional(),
  extra: z.record(z.unknown()).optional(),
  assets: z.array(OtaAssetInputSchema).max(2000).default([]),
  /** Publish immediately at rolloutPercent (archives the live release in the slot). */
  publish: z.boolean().default(false),
  rolloutPercent: z.number().int().min(0).max(100).default(100),
});
export type CreateOtaReleaseRequest = z.input<typeof CreateOtaReleaseRequestSchema>;

export const OtaReleaseDtoSchema = z.object({
  id: z.string(),
  channel: z.string(),
  runtimeVersion: z.string(),
  platform: OtaPlatformSchema,
  kind: z.enum(['UPDATE', 'ROLLBACK']),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']),
  rolloutPercent: z.number().int(),
  sequence: z.number().int(),
  message: z.string().nullable(),
  gitCommit: z.string().nullable(),
  assetCount: z.number().int(),
  publishedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  /** Set when a roll back made this release: the update it is a copy of (0 = the store build). */
  restoredFrom: z.number().int().nullable().optional(),
});
export type OtaReleaseDto = z.infer<typeof OtaReleaseDtoSchema>;

/**
 * The update "Roll back" returns to: the newest one that was live before `live`
 * (before the original, when `live` is itself a restored copy). Null = none, so
 * phones go back to the build from the store. `rows` = one channel/platform/runtime.
 */
export function rollbackTarget<
  R extends {
    sequence: number;
    kind: string;
    status: string;
    publishedAt: unknown;
    restoredFrom?: number | null;
  },
>(rows: R[], live: { sequence: number; restoredFrom?: number | null }): R | null {
  const before = live.restoredFrom ?? live.sequence;
  return (
    rows
      .filter(
        (r) =>
          r.kind === 'UPDATE' && r.status === 'ARCHIVED' && r.publishedAt && r.sequence < before,
      )
      .sort((a, b) => b.sequence - a.sequence)[0] ?? null
  );
}

export const OtaReleaseListQuerySchema = z.object({
  channel: z.string().optional(),
  platform: OtaPlatformSchema.optional(),
  runtimeVersion: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});
export type OtaReleaseListQuery = z.input<typeof OtaReleaseListQuerySchema>;

export const OtaRolloutRequestSchema = z.object({
  rolloutPercent: z.number().int().min(0).max(100),
  reason: z.string().max(500).optional(),
});
export type OtaRolloutRequest = z.infer<typeof OtaRolloutRequestSchema>;

/** POST /v1/admin/ota/assets/presign — publish script uploads content-addressed files. */
export const OtaAssetPresignRequestSchema = z.object({
  files: z
    .array(
      z.object({
        sha256Hex: z.string().regex(/^[a-f0-9]{64}$/),
        contentType: z.string().max(100),
        fileExtension: z.string().max(20),
      }),
    )
    .min(1)
    .max(2000),
});
export type OtaAssetPresignRequest = z.infer<typeof OtaAssetPresignRequestSchema>;

export const OtaAssetPresignResponseSchema = z.object({
  files: z.array(
    z.object({
      sha256Hex: z.string(),
      storageKey: z.string(),
      /** null when the object already exists (content-addressed; skip the upload). */
      uploadUrl: z.string().url().nullable(),
      headers: z.record(z.string()),
    }),
  ),
});
export type OtaAssetPresignResponse = z.infer<typeof OtaAssetPresignResponseSchema>;

/** POST /v1/admin/ota/rollback — archive the live release and publish a copy of the previous update (or a return to the store build) at 100%. */
export const OtaRollbackRequestSchema = z.object({
  channel: z.string().max(40).default('production'),
  platform: OtaPlatformSchema,
  runtimeVersion: z.string().min(1).max(80),
  reason: z.string().max(500).optional(),
});
export type OtaRollbackRequest = z.input<typeof OtaRollbackRequestSchema>;
