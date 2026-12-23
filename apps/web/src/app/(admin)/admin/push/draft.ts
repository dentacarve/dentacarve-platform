/** Composer draft ⇄ API request (pure; unit-tested). */
import type {
  PushAudience,
  PushAudienceKind,
  PushBroadcastRequest,
  PushTargetOption,
} from '@dd/shared';

/** In-app destinations (same paths as docs/DEEP-LINKS.md; the app resolves them). */
export const DESTINATIONS = [
  { value: '', label: 'Just open the app' },
  { value: '/app', label: 'Home' },
  { value: '/app/new', label: 'New order' },
  { value: '/app/cases', label: 'Cases' },
  { value: '/app/alerts', label: 'Alerts' },
  { value: '/app/billing', label: 'Plan & credits' },
  { value: '/app/account', label: 'Account' },
  { value: 'custom', label: 'Custom link…' },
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
  scheduledFor: string;
}

export function fromRequest(r?: Partial<PushBroadcastRequest>): Draft {
  const a = (r?.audience ?? { kind: 'all' }) as PushAudience;
  const known = DESTINATIONS.some((d) => d.value === (r?.link ?? '') && d.value !== 'custom');
  return {
    title: r?.title ?? '',
    body: r?.body ?? '',
    imageUrl: r?.imageUrl ?? '',
    destination: known ? (r?.link ?? '') : 'custom',
    customLink: known ? '' : (r?.link ?? ''),
    // One clinic / one person: keep the kind and make the sender pick again (never widen to everyone).
    kind: a.kind,
    target: null,
    ios: !a.platforms?.length || a.platforms.includes('ios'),
    android: !a.platforms?.length || a.platforms.includes('android'),
    minAppVersion: a.minAppVersion ?? '',
    maxAppVersion: a.maxAppVersion ?? '',
    locales: a.locales?.join(', ') ?? '',
    activeWithinDays: a.activeWithinDays ? String(a.activeWithinDays) : '',
    when: 'now',
    scheduledFor: '',
  };
}

/** Draft → API audience (pure; exported for tests). */
export function toAudience(d: Draft): PushAudience {
  const platforms =
    d.ios && d.android ? undefined : d.ios ? ['ios' as const] : ['android' as const];
  const locales = d.locales
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return {
    kind: d.kind,
    ...(d.kind === 'org' && d.target ? { orgId: d.target.id } : {}),
    ...(d.kind === 'user' && d.target ? { userId: d.target.id } : {}),
    ...(platforms ? { platforms } : {}),
    ...(d.minAppVersion.trim() ? { minAppVersion: d.minAppVersion.trim() } : {}),
    ...(d.maxAppVersion.trim() ? { maxAppVersion: d.maxAppVersion.trim() } : {}),
    ...(locales.length ? { locales } : {}),
    ...(d.activeWithinDays ? { activeWithinDays: Number(d.activeWithinDays) } : {}),
  };
}

export function toRequest(d: Draft): PushBroadcastRequest {
  const link = d.destination === 'custom' ? d.customLink.trim() : d.destination;
  return {
    title: d.title.trim(),
    body: d.body.trim(),
    ...(d.imageUrl.trim() ? { imageUrl: d.imageUrl.trim() } : {}),
    ...(link ? { link } : {}),
    audience: toAudience(d),
    ...(d.when === 'later' && d.scheduledFor
      ? { scheduledFor: new Date(d.scheduledFor).toISOString() }
      : {}),
  };
}
