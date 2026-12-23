'use client';
/** WIRED /v1/admin/push/* (PushAdminController). Same "preview data" fallback as lib/api/adapter. */
import type {
  PushAnalytics,
  PushAudience,
  PushAudiencePreview,
  PushBroadcastRequest,
  PushCampaignDto,
  PushDevicePage,
  PushSendResult,
  PushStats,
  PushTargetOption,
  PushTestRequest,
} from '@dd/shared';
import { isMissingEndpoint, type Loaded } from '@/lib/api/adapter';
import { api } from '@/lib/api/client';

const enc = encodeURIComponent;

async function load<D>(real: () => Promise<D>, fallback: D): Promise<Loaded<D>> {
  try {
    return { data: await real(), source: 'api' };
  } catch (e) {
    if (isMissingEndpoint(e)) return { data: fallback, source: 'stub' };
    throw e;
  }
}

const EMPTY_STATS: PushStats = {
  provider: 'LOG',
  totalDevices: 0,
  iosDevices: 0,
  androidDevices: 0,
  reachableUsers: 0,
  staleDevices: 0,
  sent7d: 0,
  failed7d: 0,
  successRate7d: null,
  campaigns30d: 0,
  scheduled: 0,
};

const get = <D>(path: string, query?: Record<string, string | number | boolean | undefined>) =>
  api.http.request<D>('GET', path, { query });
const post = <D>(path: string, body?: unknown) => api.http.request<D>('POST', path, { body });

export const pushAdmin = {
  stats: () => load(() => get<PushStats>('/v1/admin/push/stats'), EMPTY_STATS),
  analytics: (days = 30) =>
    load(() => get<PushAnalytics>('/v1/admin/push/analytics', { days }), {
      days,
      byDay: [],
      byEvent: [],
    } satisfies PushAnalytics),
  campaigns: (includeTests = true) =>
    load(
      () =>
        get<PushCampaignDto[]>('/v1/admin/push/campaigns', {
          limit: 100,
          includeTests: String(includeTests),
        }),
      [] as PushCampaignDto[],
    ),
  devices: (q: { platform?: string; q?: string; page: number }) =>
    load(
      () =>
        get<PushDevicePage>('/v1/admin/push/devices', {
          platform: q.platform || undefined,
          q: q.q || undefined,
          page: q.page,
          limit: 25,
        }),
      { items: [], total: 0, page: 1, totalPages: 1 } satisfies PushDevicePage,
    ),
  preview: (a: PushAudience) => post<PushAudiencePreview>('/v1/admin/push/audience/preview', a),
  broadcast: (body: PushBroadcastRequest) =>
    post<PushSendResult>('/v1/admin/push/broadcasts', body),
  test: (body: PushTestRequest) => post<PushCampaignDto>('/v1/admin/push/test', body),
  cancel: (id: string, reason: string) =>
    post<PushCampaignDto>(`/v1/admin/push/campaigns/${enc(id)}/cancel`, { reason }),
  deleteDevice: (id: string) =>
    api.http.request<void>('DELETE', `/v1/admin/push/devices/${enc(id)}`),
  prune: (olderThanDays: number) =>
    post<{ deleted: number }>('/v1/admin/push/devices/prune', { olderThanDays }),
  orgs: (q: string) => get<PushTargetOption[]>('/v1/admin/push/targets/orgs', { q }),
  users: (q: string) => get<PushTargetOption[]>('/v1/admin/push/targets/users', { q }),
};
