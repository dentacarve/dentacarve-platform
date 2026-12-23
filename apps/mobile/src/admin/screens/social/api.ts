import type { ReactNode } from 'react';
import { File } from 'expo-file-system';
import type {
  CreateSocialPostRequest,
  SocialAccountDto,
  SocialCommentDto,
  SocialConnectResponse,
  SocialPlatform,
  SocialPostDto,
  SocialReplyRequest,
  SocialUploadRequest,
  SocialUploadResponse,
} from '@dd/shared';
import { reachableUrl } from '../../../lib/api';
import { adminApi } from '../../session';
import type { SocialMedia } from './draft';

export const SOCIAL = ['admin', 'social'];
export const ACCOUNTS = [...SOCIAL, 'accounts'];
export const POSTS = [...SOCIAL, 'posts'];
export const commentsKey = (platform: SocialPlatform) => [...SOCIAL, 'comments', platform];

/** Header shared by every tab of the social media screen. */
export interface SocialFrame {
  title: string;
  below: ReactNode;
}

const ROOT = '/v1/admin/social';
const enc = encodeURIComponent;
const get = <D>(path: string, query?: Record<string, string | number>) =>
  adminApi().http.request<D>('GET', `${ROOT}${path}`, { query });
const post = <D>(path: string, body?: unknown) =>
  adminApi().http.request<D>('POST', `${ROOT}${path}`, { body });

export const socialAdmin = {
  accounts: () => get<SocialAccountDto[]>('/accounts'),
  connect: (p: SocialPlatform) =>
    post<SocialConnectResponse>(`/accounts/${p}/connect`, { from: 'app' }),
  refreshAccount: (p: SocialPlatform) => post<SocialAccountDto>(`/accounts/${p}/refresh`),
  disconnect: (p: SocialPlatform) =>
    adminApi().http.request<SocialAccountDto>('DELETE', `${ROOT}/accounts/${p}`),
  posts: () => get<SocialPostDto[]>('/posts', { limit: 100 }),
  create: (body: CreateSocialPostRequest) => post<SocialPostDto>('/posts', body),
  cancel: (id: string) => post<SocialPostDto>(`/posts/${enc(id)}/cancel`),
  refreshPost: (id: string) => post<SocialPostDto>(`/posts/${enc(id)}/refresh`),
  retry: (id: string, targetId: string) =>
    post<SocialPostDto>(`/posts/${enc(id)}/targets/${enc(targetId)}/retry`),
  comments: (platform: SocialPlatform) => get<SocialCommentDto[]>('/comments', { platform }),
  reply: (body: SocialReplyRequest) => post<void>('/comments/reply', body),
};

/** Sends the file straight to storage and returns the key the post is made with. */
export async function uploadMedia(m: SocialMedia): Promise<string> {
  const body: SocialUploadRequest = { contentType: m.contentType, sizeBytes: m.size };
  const target = await post<SocialUploadResponse>('/uploads', body);
  const task = new File(m.uri).createUploadTask(reachableUrl(target.uploadUrl), {
    httpMethod: 'PUT',
    headers: target.headers,
  } as Parameters<File['createUploadTask']>[1]);
  const res = await task.uploadAsync();
  if (!res || res.status < 200 || res.status >= 300)
    throw new Error('The file could not be uploaded. Nothing was posted. Try again.');
  return target.mediaKey;
}
