/** Admin phones: allow-list for the hidden admin sign-in in the app. */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Harness, type Session, startApp, TEST_DB } from './harness';
import { clinic, staff } from './helpers';

const suite = TEST_DB ? describe : describe.skip;

suite('trusted devices (e2e)', () => {
  let h: Harness;
  let admin: Session;
  let owner: Session;
  const deviceId = randomUUID();
  const trust = (id: string) => h.http.post('/v1/app/device-trust').send({ deviceId: id });

  beforeAll(async () => {
    h = await startApp({});
    admin = await staff(h, 'SUPER_ADMIN');
    ({ owner } = await clinic(h, 'Device Clinic'));
  });
  afterAll(async () => {
    await h?.close();
  });

  it('an unknown phone is not trusted, with nothing else in the answer', async () => {
    const r = await trust(deviceId).expect(200);
    expect(r.body).toEqual({ trusted: false });
    await trust('x').expect(400);
  });

  it('customers and signed-out visitors cannot see or change the list', async () => {
    await h.http.get('/v1/admin/trusted-devices').expect(401);
    await h.http.get('/v1/admin/trusted-devices').set(owner.auth).expect(403);
    await h.http
      .post('/v1/admin/trusted-devices')
      .set(owner.auth)
      .send({ deviceId, label: 'Mine' })
      .expect(403);
    expect((await trust(deviceId).expect(200)).body.trusted).toBe(false);
  });

  it('add → trusted, duplicate refused, rename, remove → not trusted', async () => {
    const add = () =>
      h.http
        .post('/v1/admin/trusted-devices')
        .set(admin.auth)
        .send({ deviceId: ` ${deviceId} `, label: 'Office iPhone', platform: 'ios' });
    const created = await add().expect(201);
    expect(created.body).toMatchObject({ deviceId, label: 'Office iPhone', platform: 'ios' });
    await add().expect(409);
    expect((await trust(deviceId).expect(200)).body.trusted).toBe(true);

    const url = `/v1/admin/trusted-devices/${created.body.id}`;
    const renamed = await h.http.put(url).set(admin.auth).send({ label: 'Desk' }).expect(200);
    expect(renamed.body.label).toBe('Desk');
    const list = await h.http.get('/v1/admin/trusted-devices').set(admin.auth).expect(200);
    expect(list.body.find((d: { id: string }) => d.id === created.body.id).lastSeenAt).toBeTruthy();

    await h.http.delete(url).set(admin.auth).expect(204);
    await h.http.delete(url).set(admin.auth).expect(404);
    expect((await trust(deviceId).expect(200)).body.trusted).toBe(false);
  });
});
