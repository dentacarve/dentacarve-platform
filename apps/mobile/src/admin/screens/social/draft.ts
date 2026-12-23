import {
  type CreateSocialPostRequest,
  hasLink,
  SOCIAL_INFO,
  SOCIAL_MAX_IMAGE_BYTES,
  SOCIAL_MAX_VIDEO_BYTES,
  SOCIAL_PLATFORMS,
  SOCIAL_VIDEO_TYPES,
  socialIssue,
  type SocialMediaType,
  type SocialPlatform,
  socialTextLength,
  type SocialUploadRequest,
} from '@dd/shared';

export interface SocialMedia {
  uri: string;
  type: SocialMediaType;
  contentType: SocialUploadRequest['contentType'];
  size: number;
}

export interface SocialDraft {
  text: string;
  title: string;
  media: SocialMedia | null;
  platforms: SocialPlatform[];
  when: 'now' | 'later';
  day: string;
  time: string;
}

export const EMPTY_DRAFT: SocialDraft = {
  text: '',
  title: '',
  media: null,
  platforms: [],
  when: 'now',
  day: '',
  time: '',
};

export const SCHEDULE_MAX_DAYS = 90;

/** Ticked platforms that can still be posted to, in the usual order. */
export const chosen = (d: SocialDraft, connected: readonly SocialPlatform[]): SocialPlatform[] =>
  SOCIAL_PLATFORMS.filter((p) => d.platforms.includes(p) && connected.includes(p));

export interface PlatformCheck {
  platform: SocialPlatform;
  count: string;
  issue: string | null;
}

export const checks = (d: SocialDraft, platforms: readonly SocialPlatform[]): PlatformCheck[] =>
  platforms.map((platform) => ({
    platform,
    count: `${socialTextLength(platform, d.text)} / ${SOCIAL_INFO[platform].maxText}`,
    issue: socialIssue(platform, d),
  }));

/** X takes money for every post; null when X is not ticked. */
export const xPriceNote = (platforms: readonly SocialPlatform[], text: string): string | null =>
  !platforms.includes('X')
    ? null
    : hasLink(text)
      ? 'X charges about $0.20 for this post, because it has a link.'
      : 'X charges about $0.015 for this post ($0.20 with a link).';

/** Why this file cannot be used; null = fine. */
export function mediaProblem(m: {
  type: SocialMediaType;
  contentType: string;
  size: number;
}): string | null {
  if (m.size <= 0) return 'This file is empty. Choose another one.';
  if (m.type === 'IMAGE')
    return m.size > SOCIAL_MAX_IMAGE_BYTES
      ? 'Pictures can be up to 5 MB. Choose a smaller one.'
      : null;
  if (!(SOCIAL_VIDEO_TYPES as readonly string[]).includes(m.contentType))
    return 'Only MP4 and MOV videos work. Choose another one.';
  return m.size > SOCIAL_MAX_VIDEO_BYTES
    ? 'Videos can be up to 100 MB. Choose a shorter one.'
    : null;
}

export const toRequest = (
  d: SocialDraft,
  platforms: SocialPlatform[],
  mediaKey: string | null,
  at: Date | null,
): CreateSocialPostRequest => ({
  text: d.text.trim(),
  title: platforms.includes('YOUTUBE') ? d.title.trim() || null : null,
  mediaKey,
  platforms,
  scheduledFor: at?.toISOString() ?? null,
});
