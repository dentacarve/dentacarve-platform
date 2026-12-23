/**
 * Social media accounts in the admin (web + app): connect each platform once,
 * write one post for several platforms, schedule it, read and answer comments.
 * The platform rules live here so the composer, the app and the API agree.
 */
import { z } from 'zod';

export const SocialPlatformSchema = z.enum(['FACEBOOK', 'INSTAGRAM', 'LINKEDIN', 'YOUTUBE', 'X']);
export type SocialPlatform = z.infer<typeof SocialPlatformSchema>;
export const SOCIAL_PLATFORMS = SocialPlatformSchema.options;

export const SocialMediaTypeSchema = z.enum(['IMAGE', 'VIDEO']);
export type SocialMediaType = z.infer<typeof SocialMediaTypeSchema>;

export interface SocialPlatformInfo {
  name: string;
  maxText: number;
  /** Media the platform cannot post without. */
  needs: SocialMediaType | 'ANY' | null;
  image: boolean;
  video: boolean;
  /** Reading costs money, so nothing is loaded until asked. */
  paidReads: boolean;
  /** Where the client ID and secret come from. */
  consoleUrl: string;
  /** What the owner has to know before connecting. */
  note: string;
}

export const SOCIAL_INFO: Record<SocialPlatform, SocialPlatformInfo> = {
  FACEBOOK: {
    name: 'Facebook',
    maxText: 5000,
    needs: null,
    image: true,
    video: true,
    paidReads: false,
    consoleUrl: 'https://developers.facebook.com/apps',
    note: 'Free. Works for your own Page when you are an admin of both the Page and the Meta app.',
  },
  INSTAGRAM: {
    name: 'Instagram',
    maxText: 2200,
    needs: 'ANY',
    image: true,
    video: true,
    paidReads: false,
    consoleUrl: 'https://developers.facebook.com/apps',
    note: 'Free. Needs a Business or Creator account and a business portfolio. Same Meta app as Facebook, with its own login configuration.',
  },
  LINKEDIN: {
    name: 'LinkedIn',
    maxText: 3000,
    needs: null,
    image: true,
    video: false,
    paidReads: false,
    consoleUrl: 'https://www.linkedin.com/developers/apps',
    note: 'Free, but LinkedIn must first approve the app for its Community Management API.',
  },
  YOUTUBE: {
    name: 'YouTube',
    maxText: 5000,
    needs: 'VIDEO',
    image: false,
    video: true,
    paidReads: false,
    consoleUrl: 'https://console.cloud.google.com/apis/credentials',
    note: 'Free. Google keeps videos sent this way private until it has reviewed the project.',
  },
  X: {
    name: 'X',
    maxText: 280,
    needs: null,
    image: true,
    video: true,
    paidReads: true,
    consoleUrl: 'https://console.x.com',
    note: 'Paid by X: about $0.015 a post, $0.20 when the post has a link. Buy credits in the X console first.',
  },
};

/** Instagram signs people in through a login configuration saved at Meta, named by an ID (not a secret). */
export const usesLoginConfig = (p: SocialPlatform): boolean => p === 'INSTAGRAM';
/** Facebook and Instagram share one Meta app, so its secret is typed only once. */
export const usesMetaApp = (p: SocialPlatform): boolean => p === 'FACEBOOK' || p === 'INSTAGRAM';

export const SOCIAL_IMAGE_TYPES = ['image/jpeg', 'image/png'] as const;
export const SOCIAL_VIDEO_TYPES = ['video/mp4', 'video/quicktime'] as const;
export const SOCIAL_MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const SOCIAL_MAX_VIDEO_BYTES = 100 * 1024 * 1024;
export const SOCIAL_TITLE_MAX = 100;

const URL_RE = /https?:\/\/\S+/gi;
export const hasLink = (text: string): boolean => /https?:\/\/\S+/i.test(text);

/** X counts every link as 23 and most non-Latin characters and emoji as 2. */
export function socialTextLength(platform: SocialPlatform, text: string): number {
  if (platform !== 'X') return [...text].length;
  const links = text.match(URL_RE)?.length ?? 0;
  let n = links * 23;
  for (const ch of text.replace(URL_RE, '')) n += (ch.codePointAt(0) ?? 0) > 0x10ff ? 2 : 1;
  return n;
}

export interface SocialDraftCheck {
  text: string;
  title?: string | null;
  media?: { type: SocialMediaType; contentType: string } | null;
}

/** Why this post cannot go to this platform; null = fine. */
export function socialIssue(platform: SocialPlatform, d: SocialDraftCheck): string | null {
  const info = SOCIAL_INFO[platform];
  const length = socialTextLength(platform, d.text);
  if (length > info.maxText)
    return `${info.name} allows ${info.maxText} characters; this has ${length}.`;
  if (info.needs === 'ANY' && !d.media) return `${info.name} needs a picture or video.`;
  if (info.needs === 'VIDEO' && d.media?.type !== 'VIDEO') return `${info.name} needs a video.`;
  if (d.media?.type === 'VIDEO' && !info.video)
    return `${info.name} takes text and pictures here, not video.`;
  if (platform === 'INSTAGRAM' && d.media?.contentType === 'image/png')
    return 'Instagram takes JPEG pictures only.';
  if (platform === 'YOUTUBE' && !d.title?.trim()) return 'YouTube needs a title.';
  if (platform !== 'YOUTUBE' && !d.text.trim() && !d.media) return 'Write something first.';
  return null;
}

export const SocialAccountDtoSchema = z.object({
  platform: SocialPlatformSchema,
  /** NOT_SET_UP: app keys missing or incomplete. READY: keys saved, not connected. */
  status: z.enum(['NOT_SET_UP', 'READY', 'CONNECTED', 'RECONNECT']),
  clientId: z.string().nullable(),
  /** Instagram's login configuration at Meta; null on the other platforms. */
  configId: z.string().nullable(),
  name: z.string().nullable(),
  handle: z.string().nullable(),
  profileUrl: z.string().nullable(),
  followers: z.number().int().nullable(),
  statsAt: z.string().datetime().nullable(),
  expiresAt: z.string().datetime().nullable(),
  connectedAt: z.string().datetime().nullable(),
  lastError: z.string().nullable(),
  /** Paste this into the platform's app settings. */
  callbackUrl: z.string(),
});
export type SocialAccountDto = z.infer<typeof SocialAccountDtoSchema>;

export const SocialKeysRequestSchema = z.object({
  clientId: z.string().trim().min(3).max(300),
  /** Left out = keep the one already saved for this client ID (Facebook and Instagram share). */
  clientSecret: z.string().trim().min(3).max(500).optional(),
  configId: z
    .string()
    .trim()
    .regex(/^\d{5,30}$/, 'The configuration ID is a number')
    .optional(),
});
export type SocialKeysRequest = z.infer<typeof SocialKeysRequestSchema>;

export const SocialConnectRequestSchema = z.object({ from: z.enum(['web', 'app']).default('web') });
export type SocialConnectRequest = z.input<typeof SocialConnectRequestSchema>;
export const SocialConnectResponseSchema = z.object({ authorizeUrl: z.string().url() });
export type SocialConnectResponse = z.infer<typeof SocialConnectResponseSchema>;

export const SocialUploadRequestSchema = z.object({
  contentType: z.enum([...SOCIAL_IMAGE_TYPES, ...SOCIAL_VIDEO_TYPES]),
  sizeBytes: z.number().int().positive().max(SOCIAL_MAX_VIDEO_BYTES),
});
export type SocialUploadRequest = z.infer<typeof SocialUploadRequestSchema>;
export const SocialUploadResponseSchema = z.object({
  mediaKey: z.string(),
  uploadUrl: z.string().url(),
  headers: z.record(z.string()),
});
export type SocialUploadResponse = z.infer<typeof SocialUploadResponseSchema>;

export const CreateSocialPostRequestSchema = z.object({
  text: z.string().max(5000).default(''),
  title: z.string().trim().max(SOCIAL_TITLE_MAX).nullable().default(null),
  mediaKey: z.string().max(200).nullable().default(null),
  platforms: z.array(SocialPlatformSchema).min(1).max(5),
  /** Null = now. */
  scheduledFor: z.string().datetime().nullable().default(null),
});
export type CreateSocialPostRequest = z.input<typeof CreateSocialPostRequestSchema>;

export const SocialTargetDtoSchema = z.object({
  id: z.string(),
  platform: SocialPlatformSchema,
  status: z.enum(['WAITING', 'PUBLISHING', 'PUBLISHED', 'FAILED', 'CANCELLED']),
  url: z.string().nullable(),
  error: z.string().nullable(),
  likes: z.number().int().nullable(),
  comments: z.number().int().nullable(),
  publishedAt: z.string().datetime().nullable(),
});
export type SocialTargetDto = z.infer<typeof SocialTargetDtoSchema>;

export const SocialPostDtoSchema = z.object({
  id: z.string(),
  text: z.string(),
  title: z.string().nullable(),
  mediaType: SocialMediaTypeSchema.nullable(),
  mediaUrl: z.string().nullable(),
  status: z.enum(['SCHEDULED', 'PUBLISHING', 'PUBLISHED', 'PARTIAL', 'FAILED', 'CANCELLED']),
  scheduledFor: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  createdBy: z.string().nullable(),
  targets: z.array(SocialTargetDtoSchema),
});
export type SocialPostDto = z.infer<typeof SocialPostDtoSchema>;

export const SocialCommentDtoSchema = z.object({
  id: z.string(),
  platform: SocialPlatformSchema,
  /** What the reply is sent to. */
  replyTo: z.string(),
  author: z.string(),
  text: z.string(),
  createdAt: z.string().datetime().nullable(),
  postText: z.string().nullable(),
  postUrl: z.string().nullable(),
  answered: z.boolean(),
});
export type SocialCommentDto = z.infer<typeof SocialCommentDtoSchema>;

export const SocialReplyRequestSchema = z.object({
  platform: SocialPlatformSchema,
  replyTo: z.string().min(1).max(300),
  text: z.string().trim().min(1).max(2000),
});
export type SocialReplyRequest = z.infer<typeof SocialReplyRequestSchema>;
