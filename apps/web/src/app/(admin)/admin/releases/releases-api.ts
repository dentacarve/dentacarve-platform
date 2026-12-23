'use client';
/** OTA calls not in lib/api/adapter yet. WIRED POST /v1/admin/ota/releases/:id/archive. */
import type { OtaReleaseDto } from '@dd/shared';
import { api } from '@/lib/api/client';

export const otaExtra = {
  archive: (id: string, reason: string) =>
    api.http.request<OtaReleaseDto>(
      'POST',
      `/v1/admin/ota/releases/${encodeURIComponent(id)}/archive`,
      { body: { reason } },
    ),
};

/**
 * Release rows of one channel × platform slot, newest first, each with the
 * reason its rollout controls are blocked (a release older than the live one
 * in the same runtime can't be rolled out: devices never downgrade — use
 * Roll back). Pure; unit-tested.
 */
export function slotRows(
  releases: OtaReleaseDto[],
  channel: string,
  platform: string,
): { r: OtaReleaseDto; live: boolean; blocked: string | null; prevSequence: number | null }[] {
  const rows = releases
    .filter((r) => r.channel === channel && r.platform === platform)
    .sort((a, b) => b.sequence - a.sequence || b.createdAt.localeCompare(a.createdAt));
  const liveByRuntime = new Map<string, OtaReleaseDto>();
  for (const r of rows)
    if (r.status === 'PUBLISHED' && !liveByRuntime.has(r.runtimeVersion))
      liveByRuntime.set(r.runtimeVersion, r);
  return rows.map((r) => {
    const live = liveByRuntime.get(r.runtimeVersion);
    const isLive = live?.id === r.id;
    const prev = isLive
      ? rows.find(
          (x) =>
            x.runtimeVersion === r.runtimeVersion &&
            x.kind === 'UPDATE' &&
            x.status === 'ARCHIVED' &&
            x.publishedAt &&
            x.sequence < r.sequence,
        )
      : undefined;
    return {
      r,
      live: isLive,
      blocked:
        r.status === 'ARCHIVED'
          ? 'Archived — use Roll back on the live release to restore it'
          : !isLive && live && live.sequence > r.sequence
            ? `Older than live #${live.sequence} — devices won't downgrade. Roll back instead.`
            : null,
      prevSequence: prev?.sequence ?? null,
    };
  });
}
