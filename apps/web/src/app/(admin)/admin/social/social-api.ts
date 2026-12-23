'use client';
/** WIRED /v1/admin/social/* (SocialAdminController). */
import type {
  CreateSocialPostRequest,
  SocialAccountDto,
  SocialCommentDto,
  SocialConnectResponse,
  SocialKeysRequest,
  SocialPlatform,
  SocialPostDto,
  SocialReplyRequest,
  SocialUploadRequest,
  SocialUploadResponse,
} from '@dd/shared';
import { api } from '@/lib/api/client';

const enc = encodeURIComponent;
const ROOT = '/v1/admin/social';
const get = <D>(path: string, query?: Record<string, string | number>) =>
  api.http.request<D>('GET', `${ROOT}/${path}`, { query });
const post = <D>(path: string, body: unknown = {}) =>
  api.http.request<D>('POST', `${ROOT}/${path}`, { body });

export const SOCIAL = ['social'];

export const social = {
  accounts: () => get<SocialAccountDto[]>('accounts'),
  saveKeys: (p: SocialPlatform, body: SocialKeysRequest) =>
    api.http.request<SocialAccountDto>('PUT', `${ROOT}/accounts/${p}/keys`, { body }),
  connect: (p: SocialPlatform) =>
    post<SocialConnectResponse>(`accounts/${p}/connect`, { from: 'web' }),
  refreshAccount: (p: SocialPlatform) => post<SocialAccountDto>(`accounts/${p}/refresh`),
  disconnect: (p: SocialPlatform) =>
    api.http.request<SocialAccountDto>('DELETE', `${ROOT}/accounts/${p}`),
  posts: () => get<SocialPostDto[]>('posts', { limit: 50 }),
  create: (body: CreateSocialPostRequest) => post<SocialPostDto>('posts', body),
  cancel: (id: string) => post<SocialPostDto>(`posts/${enc(id)}/cancel`),
  refreshPost: (id: string) => post<SocialPostDto>(`posts/${enc(id)}/refresh`),
  retry: (id: string, target: string) =>
    post<SocialPostDto>(`posts/${enc(id)}/targets/${enc(target)}/retry`),
  comments: (platform: SocialPlatform) => get<SocialCommentDto[]>('comments', { platform }),
  reply: (body: SocialReplyRequest) => post<void>('comments/reply', body),
  async upload(file: Blob, contentType: SocialUploadRequest['contentType']): Promise<string> {
    const t = await post<SocialUploadResponse>('uploads', { contentType, sizeBytes: file.size });
    const res = await fetch(t.uploadUrl, { method: 'PUT', headers: t.headers, body: file });
    if (!res.ok) throw new Error('The file did not upload. Try again.');
    return t.mediaKey;
  },
};
