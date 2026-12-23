import type { ReactNode } from 'react';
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
import { adminApi } from '../../session';

export const PUSH = ['admin', 'push'];

/** Header and warning shared by every tab of the push screen. */
export interface PushFrame {
  title: string;
  below: ReactNode;
  notice: ReactNode;
}

const ROOT = '/v1/admin/push';
const enc = encodeURIComponent;
const get = <D>(path: string, query?: Record<string, string | number | undefined>) =>
  adminApi().http.request<D>('GET', `${ROOT}${path}`, { query });
const post = <D>(path: string, body: unknown) =>
  adminApi().http.request<D>('POST', `${ROOT}${path}`, { body });

export const pushAdmin = {
  stats: () => get<PushStats>('/stats'),
  analytics: (days: number) => get<PushAnalytics>('/analytics', { days }),
  campaigns: (includeTests: boolean) =>
    get<PushCampaignDto[]>('/campaigns', { limit: 100, includeTests: String(includeTests) }),
  devices: (q: { platform: string; q: string; page: number }) =>
    get<PushDevicePage>('/devices', {
      platform: q.platform || undefined,
      q: q.q || undefined,
      page: q.page,
      limit: 25,
    }),
  preview: (a: PushAudience) => post<PushAudiencePreview>('/audience/preview', a),
  broadcast: (body: PushBroadcastRequest) => post<PushSendResult>('/broadcasts', body),
  test: (body: PushTestRequest) => post<PushCampaignDto>('/test', body),
  cancel: (id: string, reason: string) =>
    post<PushCampaignDto>(`/campaigns/${enc(id)}/cancel`, { reason }),
  deleteDevice: (id: string) =>
    adminApi().http.request<void>('DELETE', `${ROOT}/devices/${enc(id)}`),
  prune: (olderThanDays: number) => post<{ deleted: number }>('/devices/prune', { olderThanDays }),
  targets: (kind: 'org' | 'user', q: string) =>
    get<PushTargetOption[]>(kind === 'org' ? '/targets/orgs' : '/targets/users', { q }),
};
