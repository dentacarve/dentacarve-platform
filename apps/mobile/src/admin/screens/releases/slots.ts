import type { OtaReleaseDto } from '@dd/shared';

export type ReleasePlatform = 'ios' | 'android';
export const PLATFORM_LABEL: Record<ReleasePlatform, string> = { ios: 'iOS', android: 'Android' };

export interface SlotRow {
  r: OtaReleaseDto;
  live: boolean;
  /** Why the rollout controls are off. */
  blocked: string | null;
  /** The update a roll back would bring back. */
  prevSequence: number | null;
}

/**
 * Releases of one channel and platform, newest first. A release older than the
 * live one in the same runtime cannot be rolled out: phones never downgrade.
 */
export function slotRows(releases: OtaReleaseDto[], channel: string, platform: string): SlotRow[] {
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
          ? 'Archived. Use Roll back on the live release to restore it.'
          : !isLive && live && live.sequence > r.sequence
            ? `Older than live #${live.sequence}. Phones do not downgrade. Roll back instead.`
            : null,
      prevSequence: prev?.sequence ?? null,
    };
  });
}

export type PendingRelease =
  | { kind: 'rollout'; r: OtaReleaseDto; pct: number }
  | { kind: 'rollback'; r: OtaReleaseDto; prev: number | null }
  | { kind: 'archive'; r: OtaReleaseDto };

export function confirmCopy(p: PendingRelease): {
  title: string;
  description: string;
  confirmLabel: string;
  danger: boolean;
} {
  const slot = `${p.r.channel} ${PLATFORM_LABEL[p.r.platform]} #${p.r.sequence}`;
  if (p.kind === 'rollback')
    return {
      title: `Roll back ${slot}`,
      description: p.prev
        ? `Archives #${p.r.sequence} and puts #${p.prev} back live at 100%. Phones switch on their next launch.`
        : `Archives #${p.r.sequence}. There is no earlier update, so phones keep the bundle they have (publish a ROLLBACK release from CI to return to the store build).`,
      confirmLabel: 'Roll back',
      danger: true,
    };
  if (p.kind === 'archive')
    return {
      title: `Archive ${slot}`,
      description:
        p.r.status === 'PUBLISHED'
          ? 'It stops being served. Phones already on it keep it until a newer release or a rollback.'
          : 'It will never be served.',
      confirmLabel: 'Archive',
      danger: true,
    };
  if (p.pct === 0)
    return {
      title: `Pause ${slot}`,
      description:
        'Stays live but is served to no new phones. Phones that already updated keep it. Use Roll back to undo that.',
      confirmLabel: 'Pause',
      danger: true,
    };
  return {
    title:
      p.r.status === 'PUBLISHED' ? `Move ${slot} to ${p.pct}%` : `Publish ${slot} at ${p.pct}%`,
    description: 'Phones in the rollout pick this up on their next launch.',
    confirmLabel: 'Apply',
    danger: false,
  };
}
