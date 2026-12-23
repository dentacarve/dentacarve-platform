/**
 * Push dashboard (broadcast / schedule / cancel / test / opens / devices) and
 * OTA archive, against the real app with the log push sender.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Harness, type Session, startApp, TEST_DB } from './harness';
import { clinic, staff } from './helpers';

const suite = TEST_DB ? describe : describe.skip;
const RELEASE_TOKEN = 'e2e-release-token-0123456789abcdef0123';
const token = (tag: string) => `e2e-${tag}-${Date.now()}-${'x'.repeat(20)}`;

suite('push + OTA admin (e2e)', () => {
  let h: Harness;
  let admin: Session;
  let owner: Session;
  let orgId: string;
  const ownerToken = token('owner');

  beforeAll(async () => {
    h = await startApp({ RELEASE_TOKEN });
    admin = await staff(h, 'SUPER_ADMIN');
    ({ owner, orgId } = await clinic(h, 'Push Clinic'));
    await h.http
      .post('/v1/me/push-devices')
      .set(owner.auth)
      .send({ token: ownerToken, platform: 'android', appVersion: '1.4.0(45)' })
      .expect(204);
  });
  afterAll(async () => {
    await h?.close();
  });

  it('customers cannot open the push admin', async () => {
    await h.http.get('/v1/admin/push/stats').set(owner.auth).expect(403);
  });

  it('stats + audience preview with refinements', async () => {
    const s = await h.http.get('/v1/admin/push/stats').set(admin.auth).expect(200);
    expect(s.body.provider).toBe('LOG');
    expect(s.body.totalDevices).toBeGreaterThanOrEqual(1);
    const p = await h.http
      .post('/v1/admin/push/audience/preview')
      .set(admin.auth)
      .send({ kind: 'org', orgId })
      .expect(200);
    expect(p.body).toMatchObject({ devices: 1, users: 1, android: 1, ios: 0 });
    const ios = await h.http
      .post('/v1/admin/push/audience/preview')
      .set(admin.auth)
      .send({ kind: 'org', orgId, platforms: ['ios'] })
      .expect(200);
    expect(ios.body.devices).toBe(0);
    const newer = await h.http
      .post('/v1/admin/push/audience/preview')
      .set(admin.auth)
      .send({ kind: 'org', orgId, minAppVersion: '1.5' })
      .expect(200);
    expect(newer.body.devices).toBe(0);
  });

  it('send now → SENT, opens counted once per user', async () => {
    const r = await h.http
      .post('/v1/admin/push/broadcasts')
      .set(admin.auth)
      .send({
        title: 'Hello clinic',
        body: 'Express crowns are here',
        link: '/app/new',
        audience: { kind: 'org', orgId },
      })
      .expect(200);
    const c = r.body.campaign;
    expect(c).toMatchObject({ status: 'SENT', attempted: 1, succeeded: 1, failed: 0 });
    for (let i = 0; i < 2; i++)
      await h.http.post('/v1/me/push-opens').set(owner.auth).send({ campaignId: c.id }).expect(204);
    const list = await h.http.get('/v1/admin/push/campaigns').set(admin.auth).expect(200);
    const row = list.body.find((x: { id: string }) => x.id === c.id);
    expect(row).toMatchObject({ opened: 1, audienceLabel: 'Org: Push Clinic', link: '/app/new' });
  });

  it('opt-out users are skipped; empty audience is refused', async () => {
    await h.http
      .put('/v1/me/notification-preferences')
      .set(owner.auth)
      .send({ push: false })
      .expect(200);
    const p = await h.http
      .post('/v1/admin/push/audience/preview')
      .set(admin.auth)
      .send({ kind: 'org', orgId })
      .expect(200);
    expect(p.body).toMatchObject({ devices: 0, optedOut: 1 });
    await h.http
      .post('/v1/admin/push/broadcasts')
      .set(admin.auth)
      .send({ title: 't', body: 'b', audience: { kind: 'org', orgId } })
      .expect(422);
    await h.http
      .put('/v1/me/notification-preferences')
      .set(owner.auth)
      .send({ push: true })
      .expect(200);
  });

  it('schedule → SCHEDULED → cancel', async () => {
    const at = new Date(Date.now() + 3_600_000).toISOString();
    const r = await h.http
      .post('/v1/admin/push/broadcasts')
      .set(admin.auth)
      .send({ title: 'Later', body: 'Soon', scheduledFor: at, audience: { kind: 'org', orgId } })
      .expect(200);
    expect(r.body.campaign).toMatchObject({ status: 'SCHEDULED', scheduledFor: at });
    const c = await h.http
      .post(`/v1/admin/push/campaigns/${r.body.campaign.id}/cancel`)
      .set(admin.auth)
      .send({ reason: 'changed my mind' })
      .expect(200);
    expect(c.body.status).toBe('CANCELLED');
    await h.http
      .post(`/v1/admin/push/campaigns/${r.body.campaign.id}/cancel`)
      .set(admin.auth)
      .send({})
      .expect(412);
  });

  it('test push needs your own device', async () => {
    await h.http.post('/v1/admin/push/test').set(admin.auth).send({}).expect(412);
    await h.http
      .post('/v1/me/push-devices')
      .set(admin.auth)
      .send({ token: token('admin'), platform: 'ios' })
      .expect(204);
    const t = await h.http
      .post('/v1/admin/push/test')
      .set(admin.auth)
      .send({ title: 'Ping' })
      .expect(200);
    expect(t.body).toMatchObject({ test: true, status: 'SENT', title: 'Ping', attempted: 1 });
  });

  it('device registry: search, delete', async () => {
    const d = await h.http
      .get('/v1/admin/push/devices')
      .query({ platform: 'android', q: 'Push Clinic' })
      .set(admin.auth)
      .expect(200);
    expect(Array.isArray(d.body.items)).toBe(true);
    const mine = await h.prisma.pushDevice.findUniqueOrThrow({ where: { token: ownerToken } });
    const page = await h.http.get('/v1/admin/push/devices').set(admin.auth).expect(200);
    expect(page.body.items[0].tokenPreview).toMatch(/…/);
    await h.http.delete(`/v1/admin/push/devices/${mine.id}`).set(admin.auth).expect(204);
    expect(await h.prisma.pushDevice.findUnique({ where: { token: ownerToken } })).toBeNull();
  });

  it('release token: only the four pipeline calls, nothing else', async () => {
    const ci = { Authorization: `Bearer ${RELEASE_TOKEN}` };
    await h.http.get('/v1/admin/app-versions').set(ci).expect(200);
    await h.http
      .post('/v1/admin/ota/assets/presign')
      .set(ci)
      .send({
        files: [
          { sha256Hex: 'a'.repeat(64), contentType: 'application/javascript', fileExtension: 'js' },
        ],
      })
      .expect(200);
    const r = await h.http
      .post('/v1/admin/ota/releases')
      .set(ci)
      .send({ runtimeVersion: `ci-${Date.now()}`, platform: 'ios', kind: 'ROLLBACK' })
      .expect(201);
    const row = await h.prisma.otaRelease.findUniqueOrThrow({ where: { id: r.body.id } });
    expect(row.createdById).toBe('release-pipeline');
    const channel = 'development';
    await h.http
      .put('/v1/admin/app-versions/ios')
      .set(ci)
      .send({
        channel,
        latestBuild: 5,
        latestVersionName: '1.0.0',
        latestIsLive: true,
        minSupportedBuild: 0,
        storeUrl: null,
        message: null,
      })
      .expect(200);
    // Rolling out, rolling back and every other admin or user route still need a person.
    await h.http
      .post(`/v1/admin/ota/releases/${r.body.id}/rollout`)
      .set(ci)
      .send({ rolloutPercent: 100 })
      .expect(401);
    await h.http.get('/v1/admin/ota/releases').set(ci).expect(401);
    await h.http.get('/v1/me').set(ci).expect(401);
    await h.http
      .get('/v1/admin/app-versions')
      .set({ Authorization: `Bearer ${RELEASE_TOKEN}x` })
      .expect(401);
    await h.http.get('/v1/admin/app-versions').set(owner.auth).expect(403);
  });

  it('OTA: archive a draft once', async () => {
    const r = await h.http
      .post('/v1/admin/ota/releases')
      .set(admin.auth)
      .send({ runtimeVersion: `e2e-${Date.now()}`, platform: 'ios', kind: 'ROLLBACK' })
      .expect(201);
    expect(r.body.status).toBe('DRAFT');
    const a = await h.http
      .post(`/v1/admin/ota/releases/${r.body.id}/archive`)
      .set(admin.auth)
      .send({ reason: 'not needed' })
      .expect(200);
    expect(a.body.status).toBe('ARCHIVED');
    await h.http
      .post(`/v1/admin/ota/releases/${r.body.id}/archive`)
      .set(admin.auth)
      .send({})
      .expect(412);
  });

  it('roll back reaches phones that already took the bad update', async () => {
    const slot = { channel: 'production', platform: 'ios', runtimeVersion: `rb-${Date.now()}` };
    const make = (sequence: number, message: string, minutesAgo: number, status: string) =>
      h.prisma.otaRelease.create({
        data: {
          ...slot,
          sequence,
          message,
          status,
          publishedAt: new Date(Date.now() - minutesAgo * 60_000),
          assets: {
            create: [
              {
                storageKey: `ota/assets/${message}`,
                hash: message,
                key: message,
                contentType: 'application/javascript',
                fileExtension: '.bundle',
                isLaunchAsset: true,
              },
            ],
          },
        },
      });
    const good = await make(1, 'good', 60, 'ARCHIVED');
    const bad = await make(2, 'bad', 5, 'PUBLISHED');
    const rollback = () =>
      h.http
        .post('/v1/admin/ota/rollback')
        .set(admin.auth)
        .send({ ...slot, reason: 'e2e' });

    const first = (await rollback().expect(200)).body;
    // Phones compare dates and skip ids they already hold: it must be a new, newer release.
    expect(first).toMatchObject({
      kind: 'UPDATE',
      status: 'PUBLISHED',
      sequence: 3,
      restoredFrom: 1,
    });
    expect(first.id).not.toBe(good.id);
    expect(Date.parse(first.publishedAt)).toBeGreaterThan(bad.publishedAt!.getTime());
    const files = await h.prisma.otaReleaseAsset.findMany({ where: { releaseId: first.id } });
    expect(files.map((f) => [f.storageKey, f.isLaunchAsset])).toEqual([['ota/assets/good', true]]);

    // Nothing before the good one: back to the store build, never to the bad update.
    const second = (await rollback().expect(200)).body;
    expect(second).toMatchObject({ kind: 'ROLLBACK', status: 'PUBLISHED', restoredFrom: 0 });
    await rollback().expect(412);
    expect(await h.prisma.otaRelease.count({ where: { ...slot, status: 'PUBLISHED' } })).toBe(1);
  });
});
