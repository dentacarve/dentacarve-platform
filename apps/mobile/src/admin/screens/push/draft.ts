import type {
  PushAudience,
  PushAudienceKind,
  PushBroadcastRequest,
  PushTargetOption,
} from '@dd/shared';
import { parseDay } from '../../format';

/** In-app destinations (the app resolves the same paths as its deep links). */
export const DESTINATIONS = [
  { value: '', label: 'Just open the app' },
  { value: '/app', label: 'Home' },
  { value: '/app/new', label: 'New order' },
  { value: '/app/cases', label: 'Cases' },
  { value: '/app/alerts', label: 'Alerts' },
  { value: '/app/billing', label: 'Plan & credits' },
  { value: '/app/account', label: 'Account' },
  { value: 'custom', label: 'Custom link' },
];

export interface Draft {
  title: string;
  body: string;
  imageUrl: string;
  destination: string;
  customLink: string;
  kind: PushAudienceKind;
  target: PushTargetOption | null;
  ios: boolean;
  android: boolean;
  minAppVersion: string;
  maxAppVersion: string;
  locales: string;
  activeWithinDays: string;
  when: 'now' | 'later';
  day: string;
  time: string;
}

export function fromRequest(r?: Partial<PushBroadcastRequest>): Draft {
  const a: PushAudience = r?.audience ?? { kind: 'all' };
  const link = r?.link ?? '';
  const known = link !== 'custom' && DESTINATIONS.some((d) => d.value === link);
  return {
    title: r?.title ?? '',
    body: r?.body ?? '',
    imageUrl: r?.imageUrl ?? '',
    destination: known ? link : 'custom',
    customLink: known ? '' : link,
    // One clinic or one user stays that way and asks who again. It must never widen to everyone.
    kind: a.kind,
    target: null,
    ios: !a.platforms?.length || a.platforms.includes('ios'),
    android: !a.platforms?.length || a.platforms.includes('android'),
    minAppVersion: a.minAppVersion ?? '',
    maxAppVersion: a.maxAppVersion ?? '',
    locales: a.locales?.join(', ') ?? '',
    activeWithinDays: a.activeWithinDays ? String(a.activeWithinDays) : '',
    when: 'now',
    day: '',
    time: '',
  };
}

function toAudience(d: Draft): PushAudience {
  const locales = d.locales
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return {
    kind: d.kind,
    ...(d.kind === 'org' && d.target ? { orgId: d.target.id } : {}),
    ...(d.kind === 'user' && d.target ? { userId: d.target.id } : {}),
    ...(d.ios === d.android ? {} : { platforms: [d.ios ? 'ios' : 'android'] }),
    ...(d.minAppVersion.trim() ? { minAppVersion: d.minAppVersion.trim() } : {}),
    ...(d.maxAppVersion.trim() ? { maxAppVersion: d.maxAppVersion.trim() } : {}),
    ...(locales.length ? { locales } : {}),
    ...(d.activeWithinDays ? { activeWithinDays: Number(d.activeWithinDays) } : {}),
  };
}

/** The chosen moment on this phone's clock, or why it cannot be used (same limits as the API). */
export function scheduleOf(
  d: Pick<Draft, 'day' | 'time'>,
  now = Date.now(),
  maxDays = 30,
): { at: Date } | { problem: string } {
  const day = parseDay(d.day);
  if (!day) return { problem: 'Choose a date.' };
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(d.time.trim());
  if (!m) return { problem: 'Enter the time as HH:MM, for example 09:30 or 18:00.' };
  const at = new Date(day);
  at.setHours(Number(m[1]), Number(m[2]), 0, 0);
  if (at.getTime() < now + 60_000) return { problem: 'Choose a time at least a minute from now.' };
  if (at.getTime() > now + maxDays * 86_400_000)
    return { problem: `Choose a time in the next ${maxDays} days.` };
  return { at };
}

export function toRequest(d: Draft): PushBroadcastRequest {
  const link = d.destination === 'custom' ? d.customLink.trim() : d.destination;
  return {
    title: d.title.trim(),
    body: d.body.trim(),
    ...(d.imageUrl.trim() ? { imageUrl: d.imageUrl.trim() } : {}),
    ...(link ? { link } : {}),
    audience: toAudience(d),
  };
}
