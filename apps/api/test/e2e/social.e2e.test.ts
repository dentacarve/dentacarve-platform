/** Social media accounts: keys, sign-in, publishing, scheduling, comments. The platforms are faked. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { SocialService } from '../../src/modules/social/social.service';
import { type Harness, type Session, startApp, TEST_DB } from './harness';
import { clinic, staff } from './helpers';

const suite = TEST_DB ? describe : describe.skip;
const HOSTS = /facebook\.com|instagram\.com|linkedin\.com|googleapis\.com|api\.x\.com/;

suite('social accounts (e2e)', () => {
  let h: Harness;
  let admin: Session;
  let owner: Session;
  let calls: { method: string; url: URL; body: string; auth: string | null }[] = [];
  let answers: [string, unknown, number?][] = [];
  const realFetch = globalThis.fetch;

  beforeAll(async () => {
    h = await startApp({});
    admin = await staff(h, 'SUPER_ADMIN');
    ({ owner } = await clinic(h, 'Social Clinic'));
    await h.prisma.socialPost.deleteMany({});
    await h.prisma.socialAccount.deleteMany({});
    vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      if (!HOSTS.test(url.host)) return realFetch(input, init);
      const auth = new Headers(init?.headers).get('authorization');
      calls.push({ method: init?.method ?? 'GET', url, body: String(init?.body ?? ''), auth });
      const hit = answers.find(([part]) => url.href.includes(part));
      if (!hit)
        return new Response(JSON.stringify({ error: { message: 'not faked' } }), { status: 404 });
      return new Response(JSON.stringify(hit[1]), { status: hit[2] ?? 200 });
    });
  });
  beforeEach(() => {
    calls = [];
  });
  afterAll(async () => {
    vi.unstubAllGlobals();
    await h?.close();
  });

  const get = (p: string) => h.http.get(`/v1/admin/social/${p}`).set(admin.auth);
  const post = (p: string, body: object = {}) =>
    h.http.post(`/v1/admin/social/${p}`).set(admin.auth).send(body);
  const account = async (platform: string) =>
    (await get('accounts').expect(200)).body.find(
      (a: { platform: string }) => a.platform === platform,
    );

  async function connect(platform: string, from: 'web' | 'app' = 'web') {
    const r = await post(`accounts/${platform}/connect`, { from }).expect(200);
    const u = new URL(r.body.authorizeUrl);
    return { url: u, state: u.searchParams.get('state')! };
  }

  it('is for staff only', async () => {
    await h.http.get('/v1/admin/social/accounts').expect(401);
    await h.http.get('/v1/admin/social/accounts').set(owner.auth).expect(403);
    await h.http.post('/v1/admin/social/posts').set(owner.auth).send({}).expect(403);
  });

  it('keys are kept encrypted and never sent back', async () => {
    expect((await account('FACEBOOK')).status).toBe('NOT_SET_UP');
    await post('accounts/FACEBOOK/connect').expect(412);
    const save = (p: string, body: object) =>
      h.http.put(`/v1/admin/social/accounts/${p}/keys`).set(admin.auth).send(body);
    const secret = { clientId: 'app-1', clientSecret: 'very-secret-value' };
    // Instagram needs its login configuration; the secret has to be known from somewhere.
    await save('INSTAGRAM', secret).expect(400);
    await save('INSTAGRAM', { clientId: 'app-1', configId: '22222' }).expect(400);
    await save('X', { clientId: 'app-1' }).expect(400);
    for (const [p, body] of [
      ['FACEBOOK', secret],
      // Same Meta app: the secret saved for Facebook is reused.
      ['INSTAGRAM', { clientId: 'app-1', configId: '22222' }],
      ['X', secret],
    ] as const) {
      const r = await save(p, body).expect(200);
      expect(r.body.status).toBe('READY');
      expect(JSON.stringify(r.body)).not.toContain('very-secret');
    }
    const row = await h.prisma.socialAccount.findUniqueOrThrow({ where: { platform: 'FACEBOOK' } });
    expect(row.clientSecret).toMatch(/^enc:v1:/);
    // Another app's secret is never reused.
    await save('INSTAGRAM', { clientId: 'app-2', configId: '22222' }).expect(400);
    // Keys saved before configurations existed ask for the missing ID.
    const config = (configId: string | null) =>
      h.prisma.socialAccount.update({ where: { platform: 'INSTAGRAM' }, data: { configId } });
    await config(null);
    expect((await account('INSTAGRAM')).status).toBe('NOT_SET_UP');
    await post('accounts/INSTAGRAM/connect').expect(412);
    await config('22222');
    await h.http
      .put('/v1/admin/social/accounts/MYSPACE/keys')
      .set(admin.auth)
      .send({ clientId: 'app-1', clientSecret: 'abc' })
      .expect(400);
  });

  it('connects a Facebook Page and stores the page sign-in encrypted', async () => {
    const { url, state } = await connect('FACEBOOK');
    expect(url.host).toBe('www.facebook.com');
    expect(url.href).not.toContain('very-secret');
    expect(url.searchParams.get('scope')).toContain('pages_manage_posts');
    answers = [
      ['/oauth/access_token', { access_token: 'user-token', expires_in: 5000 }],
      [
        '/me/accounts',
        {
          data: [
            {
              id: '77',
              name: 'DentaCarve',
              access_token: 'page-token',
              username: 'dentacarve',
              followers_count: 12,
            },
          ],
        },
      ],
    ];
    const r = await h.http.get('/v1/social/callback').query({ state, code: 'abc' }).expect(302);
    expect(r.headers.location).toMatch(/\/admin\/social\?connected=FACEBOOK$/);
    expect(await account('FACEBOOK')).toMatchObject({
      status: 'CONNECTED',
      handle: 'dentacarve',
      followers: 12,
    });
    const row = await h.prisma.socialAccount.findUniqueOrThrow({ where: { platform: 'FACEBOOK' } });
    expect(row.tokens).toMatch(/^enc:v1:/);
  });

  it('connects Instagram through the Meta app, posts a picture and replies', async () => {
    const token = ['/oauth/access_token', { access_token: 'ig-system' }] as [string, unknown];
    const granted = (...ids: string[]) =>
      ['/me/assigned_instagram_accounts', { data: ids.map((id) => ({ id })) }] as [string, unknown];
    const back = async () => {
      const { url, state } = await connect('INSTAGRAM');
      expect(url.host).toBe('www.facebook.com');
      expect(url.searchParams.get('config_id')).toBe('22222');
      const r = await h.http.get('/v1/social/callback').query({ state, code: 'abc' }).expect(302);
      return decodeURIComponent(r.headers.location!.replaceAll('+', ' '));
    };
    answers = [token, granted()];
    expect(await back()).toContain('no account was ticked');
    answers = [token, granted('55', '56')];
    expect(await back()).toContain('more than one account');
    answers = [
      token,
      granted('55'),
      ['/v27.0/55?', { id: '55', username: 'dentacarve', name: 'DentaCarve', followers_count: 3 }],
    ];
    expect(await back()).toMatch(/connected=INSTAGRAM$/);
    expect(await account('INSTAGRAM')).toMatchObject({
      status: 'CONNECTED',
      handle: 'dentacarve',
      followers: 3,
      expiresAt: null,
    });

    answers = [
      ['/55/media_publish', { id: '700' }],
      ['/55/media', { id: '600' }],
      ['/600', { status_code: 'FINISHED' }],
      ['/700', { permalink: 'https://www.instagram.com/p/abc/' }],
    ];
    calls = [];
    const p = await h.prisma.socialPost.create({
      data: {
        text: 'Crown',
        mediaKey: 'social/test.jpg',
        mediaType: 'IMAGE',
        mediaContentType: 'image/jpeg',
        targets: { create: { platform: 'INSTAGRAM' } },
      },
      include: { targets: true },
    });
    await h.app.get(SocialService).publish(p.id);
    const t = await h.prisma.socialPostTarget.findUniqueOrThrow({
      where: { id: p.targets[0]!.id },
    });
    expect(t).toMatchObject({ status: 'PUBLISHED', url: 'https://www.instagram.com/p/abc/' });
    expect(calls.every((c) => c.url.host === 'graph.facebook.com')).toBe(true);
    expect(calls.filter((c) => c.url.pathname.endsWith('/media_publish'))).toHaveLength(1);

    answers = [['/c9/replies', { id: 'c10' }]];
    await post('comments/reply', { platform: 'INSTAGRAM', replyTo: 'c9', text: 'Hi' }).expect(204);
    await h.http.delete('/v1/admin/social/accounts/INSTAGRAM').set(admin.auth).expect(200);
  });

  it('refuses a made-up or cancelled sign-in; the app gets a plain page', async () => {
    const bad = await h.http
      .get('/v1/social/callback')
      .query({ state: 'zzz', code: 'a' })
      .expect(302);
    expect(bad.headers.location).toContain('error=');
    const { state } = await connect('X', 'app');
    const no = await h.http
      .get('/v1/social/callback')
      .query({ state, error: 'denied' })
      .expect(400);
    expect(no.text).toContain('The sign-in was cancelled.');
    expect((await account('X')).status).toBe('READY');
  });

  it('X renews its sign-in and sends each post once', async () => {
    const { url, state } = await connect('X', 'app');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    answers = [
      ['/2/oauth2/token', { access_token: 'x-1', refresh_token: 'r-1', expires_in: 60 }],
      ['/2/users/me', { data: { id: '5', name: 'DentaCarve', username: 'dentacarve' } }],
      ['/2/tweets', { data: { id: '900' } }],
    ];
    await h.http.get('/v1/social/callback').query({ state, code: 'abc' }).expect(200);
    answers[0] = [
      '/2/oauth2/token',
      { access_token: 'x-2', refresh_token: 'r-2', expires_in: 7200 },
    ];
    calls = [];
    const r = await post('posts', { text: 'Hello', platforms: ['X'] }).expect(201);
    expect(r.body).toMatchObject({
      status: 'PUBLISHED',
      targets: [{ platform: 'X', status: 'PUBLISHED', url: 'https://x.com/dentacarve/status/900' }],
    });
    const sent = calls.filter((c) => c.url.pathname === '/2/tweets');
    expect(sent).toHaveLength(1);
    expect(sent[0]!.auth).toBe('Bearer x-2');
    // The queued copy of the job finds nothing left to send.
    await h.app.get(SocialService).publish(r.body.id);
    expect(calls.filter((c) => c.url.pathname === '/2/tweets')).toHaveLength(1);
  });

  it('checks the platform rules before anything is sent', async () => {
    const issue = async (body: object) =>
      (await post('posts', body).expect(400)).body.error.message as string;
    expect(await issue({ text: 'a'.repeat(281), platforms: ['X'] })).toContain('280');
    expect(await issue({ text: 'Hi', platforms: ['INSTAGRAM'] })).toContain('not connected');
    expect(await issue({ text: '  ', platforms: ['FACEBOOK'] })).toContain('Write something');
    expect(calls).toHaveLength(0);
  });

  it('one platform failing does not stop the other; the failed one can be sent again', async () => {
    answers = [
      ['/77/feed', { error: { message: 'Page is limited', code: 368 } }, 400],
      ['/2/tweets', { data: { id: '901' } }],
    ];
    const r = await post('posts', { text: 'Both', platforms: ['FACEBOOK', 'X'] }).expect(201);
    expect(r.body.status).toBe('PARTIAL');
    const fb = r.body.targets[0];
    expect(fb).toMatchObject({ status: 'FAILED', error: 'Facebook: Page is limited' });
    answers = [['/77/feed', { id: '77_1' }]];
    calls = [];
    const again = await post(`posts/${r.body.id}/targets/${fb.id}/retry`).expect(200);
    expect(again.body.status).toBe('PUBLISHED');
    expect(calls.some((c) => c.url.pathname === '/2/tweets')).toBe(false);
    await post(`posts/${r.body.id}/targets/${fb.id}/retry`).expect(412);
  });

  it('says so when it is unclear whether a post went out', async () => {
    answers = [['/77/feed', { error: { message: 'Oops' } }, 502]];
    const r = await post('posts', { text: 'Unclear', platforms: ['FACEBOOK'] }).expect(201);
    expect(r.body.targets[0].error).toContain('It may still have gone out');
  });

  it('scheduled posts wait, can be cancelled, and go out when due', async () => {
    const at = new Date(Date.now() + 3_600_000).toISOString();
    const make = async () =>
      (
        await post('posts', { text: 'Later', platforms: ['FACEBOOK'], scheduledFor: at }).expect(
          201,
        )
      ).body;
    const svc = h.app.get(SocialService);
    const a = await make();
    expect(a.status).toBe('SCHEDULED');
    await svc.publish(a.id);
    expect(calls).toHaveLength(0);
    expect((await post(`posts/${a.id}/cancel`).expect(200)).body.status).toBe('CANCELLED');
    await post(`posts/${a.id}/cancel`).expect(412);

    const b = await make();
    answers = [['/77/feed', { id: '77_2' }]];
    const past = { scheduledFor: new Date(Date.now() - 1000) };
    await h.prisma.socialPost.updateMany({ where: { id: { in: [a.id, b.id] } }, data: past });
    await svc.publish(a.id);
    await svc.publish(b.id);
    expect(calls).toHaveLength(1);
    await post('posts', {
      text: 'Past',
      platforms: ['FACEBOOK'],
      scheduledFor: new Date(Date.now() - 1000).toISOString(),
    }).expect(400);
  });

  it('reads comments, marks answered ones, and replies', async () => {
    answers = [
      [
        '/77/posts',
        {
          data: [
            {
              id: '77_1',
              message: 'Post',
              comments: {
                data: [
                  {
                    id: 'c1',
                    message: 'Price?',
                    from: { id: '9', name: 'A' },
                    created_time: '2026-12-20T10:00:00+0000',
                  },
                  {
                    id: 'c2',
                    message: 'Nice',
                    from: { id: '8', name: 'B' },
                    comments: { data: [{ from: { id: '77' } }] },
                  },
                  { id: 'c3', message: 'Ours', from: { id: '77', name: 'DentaCarve' } },
                ],
              },
            },
          ],
        },
      ],
      ['/c1/comments', { id: 'c4' }],
    ];
    const r = await get('comments?platform=FACEBOOK').expect(200);
    expect(r.body.map((c: { id: string; answered: boolean }) => [c.id, c.answered])).toEqual([
      ['c1', false],
      ['c2', true],
    ]);
    await post('comments/reply', { platform: 'FACEBOOK', replyTo: 'c1', text: 'Hi' }).expect(204);
    expect(calls.at(-1)).toMatchObject({ method: 'POST', body: 'message=Hi' });
  });

  it('a dead sign-in shows as "connect again"; stuck posts are not resent', async () => {
    answers = [['/77/posts', { error: { message: 'Session expired', code: 190 } }, 400]];
    await get('comments?platform=FACEBOOK').expect(422);
    expect((await account('FACEBOOK')).status).toBe('RECONNECT');
    const p = await h.prisma.socialPost.create({
      data: {
        text: 's',
        targets: {
          create: {
            platform: 'X',
            status: 'PUBLISHING',
            updatedAt: new Date(Date.now() - 3_600_000),
          },
        },
      },
    });
    calls = [];
    const up = await h.app.get(SocialService).upkeep();
    expect(up.stuck).toBeGreaterThanOrEqual(1);
    expect(
      (await get('posts').expect(200)).body.find((x: { id: string }) => x.id === p.id).status,
    ).toBe('FAILED');
    expect(calls.some((c) => c.url.pathname === '/2/tweets')).toBe(false);
    const off = await h.http.delete('/v1/admin/social/accounts/X').set(admin.auth).expect(200);
    expect(off.body.status).toBe('READY');
  });
});
