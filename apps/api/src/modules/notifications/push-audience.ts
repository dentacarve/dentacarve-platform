/**
 * Broadcast audience targeting (pure; unit-tested). the earlier app actions/admin-push.ts
 * resolved all | platform | user | group to a PushDevice filter; DentaCarve
 * adds customers / designers / staff / one organisation, plus refinements
 * (platform, app-version range, locale, recently active). The DB filter does
 * the coarse cut; the version range and the user's push opt-out are applied
 * in memory (appVersion is a free string, prefs are JSON).
 */
import { type Prisma } from '@prisma/client';
import { type PushAudience } from '@dd/shared';

/** Role codes in the internal organisation that count as "designers". */
export const DESIGNER_ROLE_CODES = ['DESIGNER', 'FREELANCER', 'QC_REVIEWER'] as const;

const DAY_MS = 86_400_000;

/** Same rule as NotificationsService.readPrefs: User.notificationPrefs.push === false means off. */
export function pushSwitchedOff(prefs: unknown): boolean {
  return !!prefs && typeof prefs === 'object' && (prefs as { push?: unknown }).push === false;
}

/** "1.4.0(45)" / "1.4" / "1.4.0 (45)" → [1, 4, 0]; null when unparseable. */
export function parseAppVersion(v: string | null | undefined): number[] | null {
  const m = /^\s*(\d+)(?:\.(\d+))?(?:\.(\d+))?/.exec(v ?? '');
  if (!m) return null;
  return [Number(m[1]), Number(m[2] ?? 0), Number(m[3] ?? 0)];
}

export function compareVersions(a: number[], b: number[]): number {
  for (let i = 0; i < 3; i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d !== 0) return d < 0 ? -1 : 1;
  }
  return 0;
}

/** Inclusive range check. A device with an unknown version is excluded whenever a bound is set. */
export function versionInRange(
  appVersion: string | null | undefined,
  min?: string,
  max?: string,
): boolean {
  if (!min && !max) return true;
  const v = parseAppVersion(appVersion);
  if (!v) return false;
  if (min && compareVersions(v, parseAppVersion(min)!) < 0) return false;
  if (max && compareVersions(v, parseAppVersion(max)!) > 0) return false;
  return true;
}

/** Coarse Prisma filter for the audience (everything except version range + opt-out). */
export function audienceDeviceWhere(
  a: PushAudience,
  now: Date = new Date(),
): Prisma.PushDeviceWhereInput {
  const userWhere: Prisma.UserWhereInput = { status: 'ACTIVE', deletedAt: null };
  const active = { status: 'ACTIVE' } as const;
  switch (a.kind) {
    case 'customers':
      userWhere.memberships = { some: { ...active, organization: { isInternal: false } } };
      break;
    case 'designers':
      userWhere.memberships = {
        some: {
          ...active,
          organization: { isInternal: true },
          role: { code: { in: [...DESIGNER_ROLE_CODES] } },
        },
      };
      break;
    case 'staff':
      userWhere.memberships = {
        some: {
          ...active,
          organization: { isInternal: true },
          role: { code: { notIn: [...DESIGNER_ROLE_CODES] } },
        },
      };
      break;
    case 'org':
      userWhere.memberships = { some: { ...active, organizationId: a.orgId } };
      break;
    case 'all':
    case 'user':
      break;
  }
  if (a.locales?.length) userWhere.locale = { in: a.locales };
  const where: Prisma.PushDeviceWhereInput = { disabledAt: null, user: userWhere };
  if (a.kind === 'user') where.userId = a.userId;
  if (a.platforms?.length) where.platform = { in: a.platforms };
  if (a.activeWithinDays)
    where.lastSeenAt = { gte: new Date(now.getTime() - a.activeWithinDays * DAY_MS) };
  return where;
}

export interface CandidateDevice {
  token: string;
  platform: string;
  appVersion: string | null;
  userId: string;
  user: { notificationPrefs: unknown };
}

export interface Recipients<D extends CandidateDevice = CandidateDevice> {
  devices: D[];
  users: number;
  ios: number;
  android: number;
  /** Distinct users dropped because they switched push off. */
  optedOut: number;
}

/**
 * In-memory refinement: app-version range and the user's push preference
 * (a broadcast is marketing — it respects "push off"; a test-send to yourself
 * does not, set `ignorePrefs`). Tokens are de-duplicated.
 */
export function refineRecipients<D extends CandidateDevice>(
  candidates: D[],
  a: Pick<PushAudience, 'minAppVersion' | 'maxAppVersion'>,
  opts: { ignorePrefs?: boolean } = {},
): Recipients<D> {
  const seen = new Set<string>();
  const optedOut = new Set<string>();
  const devices: D[] = [];
  for (const d of candidates) {
    if (seen.has(d.token)) continue;
    seen.add(d.token);
    if (!versionInRange(d.appVersion, a.minAppVersion, a.maxAppVersion)) continue;
    if (!opts.ignorePrefs && pushSwitchedOff(d.user.notificationPrefs)) {
      optedOut.add(d.userId);
      continue;
    }
    devices.push(d);
  }
  return {
    devices,
    users: new Set(devices.map((d) => d.userId)).size,
    ios: devices.filter((d) => d.platform === 'ios').length,
    android: devices.filter((d) => d.platform === 'android').length,
    optedOut: optedOut.size,
  };
}

/** Short human label for history rows ("Customers · iOS · ≥ 1.4"). */
export function audienceLabel(
  a: PushAudience,
  names: { org?: string; user?: string } = {},
): string {
  const base =
    a.kind === 'all'
      ? 'Everyone'
      : a.kind === 'customers'
        ? 'Customers'
        : a.kind === 'designers'
          ? 'Designers'
          : a.kind === 'staff'
            ? 'Staff'
            : a.kind === 'org'
              ? `Org: ${names.org ?? a.orgId}`
              : `User: ${names.user ?? a.userId}`;
  const parts = [base];
  if (a.platforms?.length === 1) parts.push(a.platforms[0] === 'ios' ? 'iOS' : 'Android');
  if (a.minAppVersion && a.maxAppVersion) parts.push(`v${a.minAppVersion}–${a.maxAppVersion}`);
  else if (a.minAppVersion) parts.push(`≥ v${a.minAppVersion}`);
  else if (a.maxAppVersion) parts.push(`≤ v${a.maxAppVersion}`);
  if (a.locales?.length) parts.push(a.locales.join('/'));
  if (a.activeWithinDays) parts.push(`active ${a.activeWithinDays} d`);
  return parts.join(' · ');
}

/** FCM data block for a broadcast tap (string values only). */
export function broadcastData(
  campaignId: string,
  eventCode: string,
  link?: string | null,
  imageUrl?: string | null,
): Record<string, string> {
  return {
    kind: eventCode,
    eventCode,
    campaignId,
    ...(link ? { url: link } : {}),
    ...(imageUrl ? { imageUrl } : {}),
  };
}

/** Earliest / latest a broadcast may be scheduled for. */
export function validateSchedule(
  scheduledFor: string | undefined,
  now: Date = new Date(),
): { at: Date | null; error?: string } {
  if (!scheduledFor) return { at: null };
  const at = new Date(scheduledFor);
  if (Number.isNaN(at.getTime())) return { at: null, error: 'Invalid schedule time' };
  if (at.getTime() < now.getTime() + 60_000)
    return { at: null, error: 'Schedule at least a minute ahead (or send now)' };
  if (at.getTime() > now.getTime() + 30 * DAY_MS)
    return { at: null, error: 'Schedule at most 30 days ahead' };
  return { at };
}
