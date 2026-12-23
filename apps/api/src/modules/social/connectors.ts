/**
 * One connector per platform. Endpoints and scopes follow the official docs as
 * of December 2026 (Graph API v27.0, LinkedIn 202611, X API v2, YouTube v3).
 * Media: Facebook and Instagram fetch a signed link themselves; the others get
 * the bytes in chunks, so a video is never held in memory whole.
 */
import type { SocialMediaType, SocialPlatform } from '@dd/shared';
import { call, SocialError } from './http';

export interface AppKeys {
  clientId: string;
  clientSecret: string;
}
export interface Tokens {
  accessToken: string;
  refreshToken?: string;
  /** Epoch ms; undefined = does not expire. */
  expiresAt?: number;
}
export interface Profile {
  externalId: string;
  name: string;
  handle: string | null;
  profileUrl: string | null;
  followers: number | null;
}
export interface Session {
  keys: AppKeys;
  tokens: Tokens;
  externalId: string;
  handle: string | null;
}
export interface Media {
  type: SocialMediaType;
  contentType: string;
  sizeBytes: number;
  /** Signed link the platform can download from. */
  url: string;
  range(start: number, end: number): Promise<Buffer>;
}
export interface Outgoing {
  text: string;
  title: string | null;
  media: Media | null;
}
/** `pending`: the platform is still processing the upload; call again with it. */
export type PublishResult = { id: string; url: string | null } | { pending: string };
export interface Metrics {
  likes: number | null;
  comments: number | null;
}
export interface Comment {
  id: string;
  replyTo: string;
  author: string;
  text: string;
  createdAt: string | null;
  postText: string | null;
  postUrl: string | null;
  answered: boolean;
}
export interface Connector {
  authorizeUrl(keys: AppKeys, redirect: string, state: string, challenge: string): string;
  exchange(
    keys: AppKeys,
    redirect: string,
    code: string,
    verifier: string,
  ): Promise<{ tokens: Tokens; profile: Profile }>;
  /** Null = this platform cannot renew without the owner. */
  refresh(keys: AppKeys, tokens: Tokens): Promise<Tokens | null>;
  profile(s: Session): Promise<Profile>;
  publish(s: Session, post: Outgoing, pending: string | null): Promise<PublishResult>;
  metrics(s: Session, id: string): Promise<Metrics>;
  comments(s: Session): Promise<Comment[]>;
  reply(s: Session, replyTo: string, text: string): Promise<void>;
}

const FB = 'https://graph.facebook.com/v27.0';
const IG = 'https://graph.instagram.com/v27.0';
const LI = 'https://api.linkedin.com';
const YT = 'https://www.googleapis.com/youtube/v3';
const XA = 'https://api.x.com/2';
const POSTS = 10;
const enc = encodeURIComponent;
const iso = (v: string | number | undefined | null): string | null => {
  const d = v === undefined || v === null ? null : new Date(v);
  return d && !Number.isNaN(d.getTime()) ? d.toISOString() : null;
};
const num = (v: unknown): number | null =>
  v === undefined || v === null || !Number.isFinite(Number(v)) ? null : Number(v);

function authUrl(base: string, q: Record<string, string>): string {
  const u = new URL(base);
  for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v);
  return u.toString();
}

interface TokenReply {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
}
const toTokens = (t: TokenReply, prev?: Tokens): Tokens => ({
  accessToken: t.access_token,
  refreshToken: t.refresh_token ?? prev?.refreshToken,
  expiresAt: t.expires_in ? Date.now() + t.expires_in * 1000 : undefined,
});

const facebook: Connector = {
  authorizeUrl: (k, redirect, state) =>
    authUrl('https://www.facebook.com/v27.0/dialog/oauth', {
      client_id: k.clientId,
      redirect_uri: redirect,
      state,
      response_type: 'code',
      scope:
        'pages_show_list,pages_read_engagement,pages_manage_posts,pages_manage_engagement,pages_read_user_content',
    }),
  async exchange(k, redirect, code) {
    const app = { client_id: k.clientId, client_secret: k.clientSecret };
    const short = await call<TokenReply>('Facebook', `${FB}/oauth/access_token`, {
      form: { ...app, redirect_uri: redirect, code },
    });
    // A page token taken from a long-lived user token does not expire.
    const long = await call<TokenReply>('Facebook', `${FB}/oauth/access_token`, {
      form: {
        ...app,
        grant_type: 'fb_exchange_token',
        fb_exchange_token: short.data.access_token,
      },
    });
    const pages = await call<{
      data: {
        id: string;
        name: string;
        access_token: string;
        username?: string;
        link?: string;
        followers_count?: number;
      }[];
    }>('Facebook', `${FB}/me/accounts`, {
      token: long.data.access_token,
      query: { fields: 'id,name,access_token,username,link,followers_count' },
    });
    const list = pages.data.data ?? [];
    if (list.length === 0)
      throw new SocialError('Facebook: this profile does not manage any Page, or none was ticked.');
    if (list.length > 1)
      throw new SocialError(
        'Facebook: more than one Page was ticked. Connect again and tick only one.',
      );
    const p = list[0]!;
    return {
      tokens: { accessToken: p.access_token },
      profile: {
        externalId: p.id,
        name: p.name,
        handle: p.username ?? null,
        profileUrl: p.link ?? `https://www.facebook.com/${p.id}`,
        followers: num(p.followers_count),
      },
    };
  },
  refresh: async () => null,
  async profile(s) {
    const { data: p } = await call<{
      id: string;
      name: string;
      username?: string;
      link?: string;
      followers_count?: number;
    }>('Facebook', `${FB}/${s.externalId}`, {
      token: s.tokens.accessToken,
      query: { fields: 'id,name,username,link,followers_count' },
    });
    return {
      externalId: p.id,
      name: p.name,
      handle: p.username ?? null,
      profileUrl: p.link ?? null,
      followers: num(p.followers_count),
    };
  },
  async publish(s, post) {
    const token = s.tokens.accessToken;
    const m = post.media;
    if (m?.type === 'VIDEO') {
      const { data } = await call<{ id: string }>('Facebook', `${FB}/${s.externalId}/videos`, {
        token,
        form: {
          file_url: m.url,
          description: post.text,
          ...(post.title ? { title: post.title } : {}),
        },
        timeoutMs: 60_000,
      });
      return { id: data.id, url: `https://www.facebook.com/${s.externalId}/videos/${data.id}` };
    }
    const { data } = m
      ? await call<{ id: string; post_id?: string }>('Facebook', `${FB}/${s.externalId}/photos`, {
          token,
          form: { url: m.url, message: post.text },
          timeoutMs: 60_000,
        })
      : await call<{ id: string; post_id?: string }>('Facebook', `${FB}/${s.externalId}/feed`, {
          token,
          form: { message: post.text },
        });
    const id = data.post_id ?? data.id;
    return { id, url: `https://www.facebook.com/${id}` };
  },
  async metrics(s, id) {
    const { data } = await call<{
      likes?: { summary?: { total_count?: number } };
      comments?: { summary?: { total_count?: number } };
    }>('Facebook', `${FB}/${enc(id)}`, {
      token: s.tokens.accessToken,
      query: { fields: 'likes.limit(0).summary(true),comments.limit(0).summary(true)' },
    });
    return {
      likes: num(data.likes?.summary?.total_count),
      comments: num(data.comments?.summary?.total_count),
    };
  },
  async comments(s) {
    const { data } = await call<{
      data: {
        id: string;
        message?: string;
        permalink_url?: string;
        comments?: {
          data: {
            id: string;
            message?: string;
            created_time?: string;
            from?: { id: string; name: string };
            comments?: { data: { from?: { id: string } }[] };
          }[];
        };
      }[];
    }>('Facebook', `${FB}/${s.externalId}/posts`, {
      token: s.tokens.accessToken,
      query: {
        limit: String(POSTS),
        fields:
          'id,message,permalink_url,comments.limit(25).order(reverse_chronological){id,message,created_time,from,comments.limit(25){from}}',
      },
    });
    return (data.data ?? []).flatMap((p) =>
      (p.comments?.data ?? [])
        .filter((c) => c.from?.id !== s.externalId)
        .map((c) => ({
          id: c.id,
          replyTo: c.id,
          author: c.from?.name ?? 'Facebook user',
          text: c.message ?? '',
          createdAt: iso(c.created_time),
          postText: p.message ?? null,
          postUrl: p.permalink_url ?? null,
          answered: (c.comments?.data ?? []).some((r) => r.from?.id === s.externalId),
        })),
    );
  },
  async reply(s, to, text) {
    await call('Facebook', `${FB}/${enc(to)}/comments`, {
      token: s.tokens.accessToken,
      form: { message: text },
    });
  },
};

const IG_FIELDS = 'user_id,username,name,followers_count';
interface IgMe {
  user_id: string;
  username: string;
  name?: string;
  followers_count?: number;
}
const igProfile = (p: IgMe): Profile => ({
  externalId: String(p.user_id),
  name: p.name || p.username,
  handle: p.username,
  profileUrl: `https://www.instagram.com/${p.username}/`,
  followers: num(p.followers_count),
});

const instagram: Connector = {
  authorizeUrl: (k, redirect, state) =>
    authUrl('https://www.instagram.com/oauth/authorize', {
      client_id: k.clientId,
      redirect_uri: redirect,
      state,
      response_type: 'code',
      scope:
        'instagram_business_basic,instagram_business_content_publish,instagram_business_manage_comments',
    }),
  async exchange(k, redirect, code) {
    const short = await call<{ access_token?: string; data?: { access_token: string }[] }>(
      'Instagram',
      'https://api.instagram.com/oauth/access_token',
      {
        form: {
          client_id: k.clientId,
          client_secret: k.clientSecret,
          grant_type: 'authorization_code',
          redirect_uri: redirect,
          code: code.replace(/#_$/, ''),
        },
      },
    );
    const token = short.data.access_token ?? short.data.data?.[0]?.access_token;
    if (!token) throw new SocialError('Instagram sent no access token.');
    const long = await call<TokenReply>('Instagram', 'https://graph.instagram.com/access_token', {
      query: {
        grant_type: 'ig_exchange_token',
        client_secret: k.clientSecret,
        access_token: token,
      },
    });
    const me = await call<IgMe>('Instagram', `${IG}/me`, {
      token: long.data.access_token,
      query: { fields: IG_FIELDS },
    });
    return { tokens: toTokens(long.data), profile: igProfile(me.data) };
  },
  async refresh(_k, t) {
    const { data } = await call<TokenReply>(
      'Instagram',
      'https://graph.instagram.com/refresh_access_token',
      { query: { grant_type: 'ig_refresh_token', access_token: t.accessToken } },
    );
    return toTokens(data);
  },
  async profile(s) {
    const { data } = await call<IgMe>('Instagram', `${IG}/me`, {
      token: s.tokens.accessToken,
      query: { fields: IG_FIELDS },
    });
    return igProfile(data);
  },
  async publish(s, post, pending) {
    const token = s.tokens.accessToken;
    if (!post.media) throw new SocialError('Instagram needs a picture or video.');
    let container = pending;
    if (!container) {
      const video = post.media.type === 'VIDEO';
      const { data } = await call<{ id: string }>('Instagram', `${IG}/${s.externalId}/media`, {
        token,
        form: {
          caption: post.text,
          ...(video
            ? { media_type: 'REELS', video_url: post.media.url }
            : { image_url: post.media.url }),
        },
        timeoutMs: 60_000,
      });
      container = data.id;
    }
    const st = await call<{ status_code: string }>('Instagram', `${IG}/${enc(container)}`, {
      token,
      query: { fields: 'status_code' },
    });
    const code = st.data.status_code;
    if (code === 'ERROR' || code === 'EXPIRED')
      throw new SocialError('Instagram could not process this picture or video.');
    if (code === 'IN_PROGRESS') return { pending: container };
    const { data } = await call<{ id: string }>(
      'Instagram',
      `${IG}/${s.externalId}/media_publish`,
      {
        token,
        form: { creation_id: container },
      },
    );
    const link = await call<{ permalink?: string }>('Instagram', `${IG}/${data.id}`, {
      token,
      query: { fields: 'permalink' },
    }).catch(() => null);
    return { id: data.id, url: link?.data.permalink ?? null };
  },
  async metrics(s, id) {
    const { data } = await call<{ like_count?: number; comments_count?: number }>(
      'Instagram',
      `${IG}/${enc(id)}`,
      { token: s.tokens.accessToken, query: { fields: 'like_count,comments_count' } },
    );
    return { likes: num(data.like_count), comments: num(data.comments_count) };
  },
  async comments(s) {
    const { data } = await call<{
      data: {
        id: string;
        caption?: string;
        permalink?: string;
        comments?: {
          data: {
            id: string;
            text?: string;
            timestamp?: string;
            username?: string;
            replies?: { data: { username?: string }[] };
          }[];
        };
      }[];
    }>('Instagram', `${IG}/${s.externalId}/media`, {
      token: s.tokens.accessToken,
      query: {
        limit: String(POSTS),
        fields: 'id,caption,permalink,comments{id,text,timestamp,username,replies{username}}',
      },
    });
    return (data.data ?? []).flatMap((p) =>
      (p.comments?.data ?? [])
        .filter((c) => !c.username || c.username !== s.handle)
        .map((c) => ({
          id: c.id,
          replyTo: c.id,
          author: c.username ?? 'Instagram user',
          text: c.text ?? '',
          createdAt: iso(c.timestamp),
          postText: p.caption ?? null,
          postUrl: p.permalink ?? null,
          answered: (c.replies?.data ?? []).some((r) => r.username === s.handle),
        })),
    );
  },
  async reply(s, to, text) {
    await call('Instagram', `${IG}/${enc(to)}/replies`, {
      token: s.tokens.accessToken,
      form: { message: text },
    });
  },
};

const LI_HEADERS = { 'Linkedin-Version': '202611', 'X-Restli-Protocol-Version': '2.0.0' };
const orgUrn = (id: string) => `urn:li:organization:${id}`;
/** LinkedIn's text format treats these as markup unless escaped. */
const liText = (t: string) => t.replace(/[\\|{}@[\]()<>#*_~]/g, (c) => `\\${c}`);

async function liOrg(token: string, id: string): Promise<Profile> {
  const org = await call<{ localizedName?: string; vanityName?: string }>(
    'LinkedIn',
    `${LI}/rest/organizations/${id}`,
    { token, headers: LI_HEADERS },
  );
  const size = await call<{ firstDegreeSize?: number }>(
    'LinkedIn',
    `${LI}/rest/networkSizes/${enc(orgUrn(id))}`,
    { token, headers: LI_HEADERS, query: { edgeType: 'COMPANY_FOLLOWED_BY_MEMBER' } },
  ).catch(() => null);
  return {
    externalId: id,
    name: org.data.localizedName ?? 'LinkedIn page',
    handle: org.data.vanityName ?? null,
    profileUrl: `https://www.linkedin.com/company/${org.data.vanityName ?? id}`,
    followers: num(size?.data.firstDegreeSize),
  };
}

const linkedin: Connector = {
  authorizeUrl: (k, redirect, state) =>
    authUrl('https://www.linkedin.com/oauth/v2/authorization', {
      client_id: k.clientId,
      redirect_uri: redirect,
      state,
      response_type: 'code',
      scope: 'rw_organization_admin r_organization_social w_organization_social',
    }),
  async exchange(k, redirect, code) {
    const { data } = await call<TokenReply>(
      'LinkedIn',
      'https://www.linkedin.com/oauth/v2/accessToken',
      {
        form: {
          grant_type: 'authorization_code',
          client_id: k.clientId,
          client_secret: k.clientSecret,
          redirect_uri: redirect,
          code,
        },
      },
    );
    const acl = await call<{ elements: { organization: string }[] }>(
      'LinkedIn',
      `${LI}/rest/organizationAcls`,
      {
        token: data.access_token,
        headers: LI_HEADERS,
        query: { q: 'roleAssignee', role: 'ADMINISTRATOR', state: 'APPROVED' },
      },
    );
    const orgs = acl.data.elements ?? [];
    if (orgs.length === 0)
      throw new SocialError('LinkedIn: this profile is not an admin of any company page.');
    if (orgs.length > 1)
      throw new SocialError(
        'LinkedIn: this profile runs more than one company page. Connect with a profile that runs only this one.',
      );
    const id = orgs[0]!.organization.split(':').pop()!;
    return { tokens: toTokens(data), profile: await liOrg(data.access_token, id) };
  },
  async refresh(k, t) {
    if (!t.refreshToken) return null;
    const { data } = await call<TokenReply>(
      'LinkedIn',
      'https://www.linkedin.com/oauth/v2/accessToken',
      {
        form: {
          grant_type: 'refresh_token',
          refresh_token: t.refreshToken,
          client_id: k.clientId,
          client_secret: k.clientSecret,
        },
      },
    );
    return toTokens(data, t);
  },
  profile: (s) => liOrg(s.tokens.accessToken, s.externalId),
  async publish(s, post) {
    const token = s.tokens.accessToken;
    const author = orgUrn(s.externalId);
    let content: unknown;
    if (post.media) {
      if (post.media.type !== 'IMAGE')
        throw new SocialError('LinkedIn takes text and pictures here, not video.');
      const init = await call<{ value: { uploadUrl: string; image: string } }>(
        'LinkedIn',
        `${LI}/rest/images?action=initializeUpload`,
        { token, headers: LI_HEADERS, json: { initializeUploadRequest: { owner: author } } },
      );
      const bytes = await post.media.range(0, post.media.sizeBytes - 1);
      await call('LinkedIn', init.data.value.uploadUrl, {
        method: 'PUT',
        token,
        body: new Uint8Array(bytes),
        headers: { 'content-type': post.media.contentType },
        timeoutMs: 60_000,
      });
      content = { media: { id: init.data.value.image } };
    }
    const r = await call<unknown>('LinkedIn', `${LI}/rest/posts`, {
      token,
      headers: LI_HEADERS,
      json: {
        author,
        commentary: liText(post.text),
        visibility: 'PUBLIC',
        distribution: {
          feedDistribution: 'MAIN_FEED',
          targetEntities: [],
          thirdPartyDistributionChannels: [],
        },
        ...(content ? { content } : {}),
        lifecycleState: 'PUBLISHED',
        isReshareDisabledByAuthor: false,
      },
    });
    const id = r.headers.get('x-restli-id') ?? '';
    return { id, url: id ? `https://www.linkedin.com/feed/update/${id}` : null };
  },
  async metrics(s, id) {
    const { data } = await call<{
      likesSummary?: { totalLikes?: number };
      commentsSummary?: { aggregatedTotalComments?: number };
    }>('LinkedIn', `${LI}/rest/socialActions/${enc(id)}`, {
      token: s.tokens.accessToken,
      headers: LI_HEADERS,
    });
    return {
      likes: num(data.likesSummary?.totalLikes),
      comments: num(data.commentsSummary?.aggregatedTotalComments),
    };
  },
  async comments(s) {
    const token = s.tokens.accessToken;
    const me = orgUrn(s.externalId);
    const posts = await call<{ elements: { id: string; commentary?: string }[] }>(
      'LinkedIn',
      `${LI}/rest/posts`,
      { token, headers: LI_HEADERS, query: { author: me, q: 'author', count: String(POSTS) } },
    );
    const all = await Promise.all(
      (posts.data.elements ?? []).map(async (p) => {
        const c = await call<{
          elements: {
            id: string;
            commentUrn?: string;
            actor: string;
            message?: { text?: string };
            created?: { time?: number };
          }[];
        }>('LinkedIn', `${LI}/rest/socialActions/${enc(p.id)}/comments`, {
          token,
          headers: LI_HEADERS,
        });
        return (c.data.elements ?? [])
          .filter((x) => x.actor !== me)
          .map((x) => ({
            id: x.commentUrn ?? x.id,
            replyTo: x.commentUrn ?? p.id,
            // LinkedIn only gives a member number, not the name.
            author: 'LinkedIn member',
            text: x.message?.text ?? '',
            createdAt: iso(x.created?.time),
            postText: p.commentary ?? null,
            postUrl: `https://www.linkedin.com/feed/update/${p.id}`,
            answered: false,
          }));
      }),
    );
    return all.flat();
  },
  async reply(s, to, text) {
    await call('LinkedIn', `${LI}/rest/socialActions/${enc(to)}/comments`, {
      token: s.tokens.accessToken,
      headers: LI_HEADERS,
      json: {
        actor: orgUrn(s.externalId),
        message: { text },
        ...(to.startsWith('urn:li:comment:') ? { parentComment: to } : {}),
      },
    });
  },
};

const GOOGLE_TOKEN = 'https://oauth2.googleapis.com/token';
const YT_CHUNK = 8 * 1024 * 1024;

async function ytChannel(token: string): Promise<Profile> {
  const { data } = await call<{
    items?: {
      id: string;
      snippet: { title: string; customUrl?: string };
      statistics?: { subscriberCount?: string };
    }[];
  }>('YouTube', `${YT}/channels`, { token, query: { part: 'snippet,statistics', mine: 'true' } });
  const c = data.items?.[0];
  if (!c) throw new SocialError('YouTube: this Google account has no channel.');
  return {
    externalId: c.id,
    name: c.snippet.title,
    handle: c.snippet.customUrl ?? null,
    profileUrl: `https://www.youtube.com/${c.snippet.customUrl ?? `channel/${c.id}`}`,
    followers: num(c.statistics?.subscriberCount),
  };
}

const youtube: Connector = {
  authorizeUrl: (k, redirect, state, challenge) =>
    authUrl('https://accounts.google.com/o/oauth2/v2/auth', {
      client_id: k.clientId,
      redirect_uri: redirect,
      state,
      response_type: 'code',
      scope:
        'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.force-ssl',
      access_type: 'offline',
      prompt: 'consent',
      code_challenge: challenge,
      code_challenge_method: 'S256',
    }),
  async exchange(k, redirect, code, verifier) {
    const { data } = await call<TokenReply>('YouTube', GOOGLE_TOKEN, {
      form: {
        grant_type: 'authorization_code',
        client_id: k.clientId,
        client_secret: k.clientSecret,
        redirect_uri: redirect,
        code,
        code_verifier: verifier,
      },
    });
    return { tokens: toTokens(data), profile: await ytChannel(data.access_token) };
  },
  async refresh(k, t) {
    if (!t.refreshToken) return null;
    const { data } = await call<TokenReply>('YouTube', GOOGLE_TOKEN, {
      form: {
        grant_type: 'refresh_token',
        refresh_token: t.refreshToken,
        client_id: k.clientId,
        client_secret: k.clientSecret,
      },
    });
    return toTokens(data, t);
  },
  profile: (s) => ytChannel(s.tokens.accessToken),
  async publish(s, post) {
    const token = s.tokens.accessToken;
    const m = post.media;
    if (m?.type !== 'VIDEO') throw new SocialError('YouTube needs a video.');
    const start = await call<unknown>(
      'YouTube',
      'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
      {
        token,
        json: {
          // 28 = Science & Technology.
          snippet: { title: post.title ?? 'DentaCarve', description: post.text, categoryId: '28' },
          status: { privacyStatus: 'public', selfDeclaredMadeForKids: false },
        },
        headers: {
          'X-Upload-Content-Length': String(m.sizeBytes),
          'X-Upload-Content-Type': m.contentType,
        },
      },
    );
    const target = start.headers.get('location');
    if (!target) throw new SocialError('YouTube did not accept the upload.');
    let video: { id?: string } | null = null;
    for (let at = 0; at < m.sizeBytes; at += YT_CHUNK) {
      const end = Math.min(at + YT_CHUNK, m.sizeBytes) - 1;
      const r = await call<{ id?: string } | null>('YouTube', target, {
        method: 'PUT',
        token,
        body: new Uint8Array(await m.range(at, end)),
        headers: {
          'content-type': m.contentType,
          'content-range': `bytes ${at}-${end}/${m.sizeBytes}`,
        },
        timeoutMs: 60_000,
      });
      video = r.data;
    }
    if (!video?.id) throw new SocialError('YouTube did not confirm the video.', false, true);
    return { id: video.id, url: `https://www.youtube.com/watch?v=${video.id}` };
  },
  async metrics(s, id) {
    const { data } = await call<{
      items?: { statistics?: { likeCount?: string; commentCount?: string } }[];
    }>('YouTube', `${YT}/videos`, {
      token: s.tokens.accessToken,
      query: { part: 'statistics', id },
    });
    const st = data.items?.[0]?.statistics;
    return { likes: num(st?.likeCount), comments: num(st?.commentCount) };
  },
  async comments(s) {
    const { data } = await call<{
      items?: {
        id: string;
        snippet: {
          videoId?: string;
          topLevelComment: {
            snippet: { authorDisplayName: string; textDisplay: string; publishedAt?: string };
          };
        };
        replies?: { comments: { snippet: { authorChannelId?: { value: string } } }[] };
      }[];
    }>('YouTube', `${YT}/commentThreads`, {
      token: s.tokens.accessToken,
      query: {
        part: 'snippet,replies',
        allThreadsRelatedToChannelId: s.externalId,
        maxResults: '50',
        textFormat: 'plainText',
      },
    });
    return (data.items ?? []).map((t) => {
      const c = t.snippet.topLevelComment.snippet;
      return {
        id: t.id,
        replyTo: t.id,
        author: c.authorDisplayName,
        text: c.textDisplay,
        createdAt: iso(c.publishedAt),
        postText: null,
        postUrl: t.snippet.videoId
          ? `https://www.youtube.com/watch?v=${t.snippet.videoId}&lc=${t.id}`
          : null,
        answered: (t.replies?.comments ?? []).some(
          (r) => r.snippet.authorChannelId?.value === s.externalId,
        ),
      };
    });
  },
  async reply(s, to, text) {
    await call('YouTube', `${YT}/comments`, {
      token: s.tokens.accessToken,
      query: { part: 'snippet' },
      json: { snippet: { parentId: to, textOriginal: text } },
    });
  },
};

const X_CHUNK = 4 * 1024 * 1024;
const xBasic = (k: AppKeys) => ({
  authorization: `Basic ${Buffer.from(`${enc(k.clientId)}:${enc(k.clientSecret)}`).toString('base64')}`,
});
async function xMe(token: string): Promise<Profile> {
  const { data } = await call<{
    data: {
      id: string;
      name: string;
      username: string;
      public_metrics?: { followers_count?: number };
    };
  }>('X', `${XA}/users/me`, { token, query: { 'user.fields': 'public_metrics' } });
  const u = data.data;
  return {
    externalId: u.id,
    name: u.name,
    handle: u.username,
    profileUrl: `https://x.com/${u.username}`,
    followers: num(u.public_metrics?.followers_count),
  };
}
interface XMedia {
  data: { id: string; processing_info?: { state: string } };
}

const x: Connector = {
  authorizeUrl: (k, redirect, state, challenge) =>
    authUrl('https://x.com/i/oauth2/authorize', {
      client_id: k.clientId,
      redirect_uri: redirect,
      state,
      response_type: 'code',
      scope: 'tweet.read tweet.write users.read media.write offline.access',
      code_challenge: challenge,
      code_challenge_method: 'S256',
    }),
  async exchange(k, redirect, code, verifier) {
    const { data } = await call<TokenReply>('X', `${XA}/oauth2/token`, {
      headers: xBasic(k),
      form: {
        grant_type: 'authorization_code',
        client_id: k.clientId,
        redirect_uri: redirect,
        code,
        code_verifier: verifier,
      },
    });
    return { tokens: toTokens(data), profile: await xMe(data.access_token) };
  },
  async refresh(k, t) {
    if (!t.refreshToken) return null;
    const { data } = await call<TokenReply>('X', `${XA}/oauth2/token`, {
      headers: xBasic(k),
      form: { grant_type: 'refresh_token', refresh_token: t.refreshToken, client_id: k.clientId },
    });
    return toTokens(data, t);
  },
  profile: (s) => xMe(s.tokens.accessToken),
  async publish(s, post, pending) {
    const token = s.tokens.accessToken;
    const m = post.media;
    let mediaId = pending;
    if (m && !mediaId) {
      const init = await call<XMedia>('X', `${XA}/media/upload/initialize`, {
        token,
        json: {
          media_category: m.type === 'VIDEO' ? 'tweet_video' : 'tweet_image',
          media_type: m.contentType,
          total_bytes: m.sizeBytes,
        },
      });
      mediaId = init.data.data.id;
      for (let at = 0, i = 0; at < m.sizeBytes; at += X_CHUNK, i++) {
        const form = new FormData();
        form.set('segment_index', String(i));
        const bytes = await m.range(at, Math.min(at + X_CHUNK, m.sizeBytes) - 1);
        form.set('media', new Blob([new Uint8Array(bytes)], { type: m.contentType }));
        await call('X', `${XA}/media/upload/${mediaId}/append`, {
          token,
          body: form,
          timeoutMs: 60_000,
        });
      }
      const fin = await call<XMedia>('X', `${XA}/media/upload/${mediaId}/finalize`, {
        method: 'POST',
        token,
      });
      const state = fin.data.data.processing_info?.state;
      if (state && state !== 'succeeded') return { pending: mediaId };
    } else if (mediaId) {
      const st = await call<XMedia>('X', `${XA}/media/upload`, {
        token,
        query: { command: 'STATUS', media_id: mediaId },
      });
      const state = st.data.data.processing_info?.state;
      if (state === 'failed') throw new SocialError('X could not process this video.');
      if (state && state !== 'succeeded') return { pending: mediaId };
    }
    const { data } = await call<{ data: { id: string } }>('X', `${XA}/tweets`, {
      token,
      json: { text: post.text, ...(mediaId ? { media: { media_ids: [mediaId] } } : {}) },
    });
    return { id: data.data.id, url: `https://x.com/${s.handle ?? 'i'}/status/${data.data.id}` };
  },
  async metrics(s, id) {
    const { data } = await call<{
      data?: { public_metrics?: { like_count?: number; reply_count?: number } };
    }>('X', `${XA}/tweets/${enc(id)}`, {
      token: s.tokens.accessToken,
      query: { 'tweet.fields': 'public_metrics' },
    });
    const p = data.data?.public_metrics;
    return { likes: num(p?.like_count), comments: num(p?.reply_count) };
  },
  async comments(s) {
    const { data } = await call<{
      data?: { id: string; text: string; author_id: string; created_at?: string }[];
      includes?: { users?: { id: string; username: string }[] };
    }>('X', `${XA}/users/${s.externalId}/mentions`, {
      token: s.tokens.accessToken,
      query: { max_results: '20', 'tweet.fields': 'created_at,author_id', expansions: 'author_id' },
    });
    const names = new Map((data.includes?.users ?? []).map((u) => [u.id, u.username]));
    return (data.data ?? [])
      .filter((t) => t.author_id !== s.externalId)
      .map((t) => ({
        id: t.id,
        replyTo: t.id,
        author: names.has(t.author_id) ? `@${names.get(t.author_id)}` : 'X user',
        text: t.text,
        createdAt: iso(t.created_at),
        postText: null,
        postUrl: `https://x.com/${names.get(t.author_id) ?? 'i'}/status/${t.id}`,
        answered: false,
      }));
  },
  async reply(s, to, text) {
    await call('X', `${XA}/tweets`, {
      token: s.tokens.accessToken,
      json: { text, reply: { in_reply_to_tweet_id: to } },
    });
  },
};

export const CONNECTORS: Record<SocialPlatform, Connector> = {
  FACEBOOK: facebook,
  INSTAGRAM: instagram,
  LINKEDIN: linkedin,
  YOUTUBE: youtube,
  X: x,
};
