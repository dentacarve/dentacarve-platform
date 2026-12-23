/** OTP login, lockout, no-session-without-verify, refresh rotation + reuse detection. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SettingsService } from '../../src/modules/config-centre/settings.service';
import {
  codeFor,
  type Harness,
  login,
  startApp,
  TEST_DB,
  uniqueEmail,
  uniquePhone,
} from './harness';

const suite = TEST_DB ? describe : describe.skip;

suite('auth (e2e)', () => {
  let h: Harness;
  beforeAll(async () => {
    h = await startApp();
  });
  afterAll(async () => {
    await h?.close();
  });

  it('health and OpenAPI-documented public routes need no token', async () => {
    await h.http.get('/v1/health/live').expect(200);
    await h.http.get('/v1/auth/channels').query({ countryCode: 'IN' }).expect(200);
  });

  it('OTP happy path: send -> verify creates the user, returns tokens, /me works', async () => {
    const phone = uniquePhone();
    const send = await h.http
      .post('/v1/auth/otp/send')
      .send({ identifier: phone, purpose: 'LOGIN' })
      .expect(200);
    expect(send.body).toMatchObject({ channel: 'SMS', challengeId: expect.any(String) });
    expect(send.body.destination).not.toContain(phone.slice(4, 9));
    expect(send.body.devCode).toBeUndefined(); // only in NODE_ENV=development
    const v = await h.http
      .post('/v1/auth/otp/verify')
      .send({ challengeId: send.body.challengeId, code: codeFor(phone) })
      .expect(200);
    expect(v.body).toMatchObject({
      isNewUser: true,
      accessToken: expect.any(String),
      refreshToken: expect.stringMatching(/^rt_/),
    });
    const me = await h.http
      .get('/v1/me')
      .set('Authorization', `Bearer ${v.body.accessToken}`)
      .expect(200);
    expect(me.body.identifiers).toEqual([
      expect.objectContaining({ type: 'PHONE', value: phone, verified: true }),
    ]);

    // second login: same user, not new
    const again = await login(h, phone);
    expect(again.userId).toBe(me.body.id);
    const audits = await h.prisma.auditLog.count({
      where: { actorUserId: me.body.id, action: 'auth.login' },
    });
    expect(audits).toBe(2);
  });

  it('PATCH /v1/me updates the name (audited)', async () => {
    const s = await login(h, uniqueEmail('name'));
    const r = await h.http.patch('/v1/me').set(s.auth).send({ name: 'Dr Asha' }).expect(200);
    expect(r.body.name).toBe('Dr Asha');
    expect(
      await h.prisma.auditLog.count({
        where: { entityId: s.userId, action: 'user.profile.updated' },
      }),
    ).toBe(1);
  });

  it('fixed-code sample account: email and foreign phone both work, nobody else can use the code', async () => {
    const email = uniqueEmail('sample');
    const phone = '+12025550142';
    const other = '+12025550143';
    const code = '483920';
    const settings = h.app.get(SettingsService);
    const key = {
      key_scopeType_scopeId: { key: 'otp.reviewer', scopeType: 'GLOBAL' as const, scopeId: '*' },
    };
    const value = { enabled: true, identifier: email, phone, code };
    const before = await h.prisma.setting.findUnique({ where: key });
    const send = (identifier: string) =>
      h.http.post('/v1/auth/otp/send').send({ identifier, purpose: 'LOGIN' });
    const verify = (challengeId: string, c: string) =>
      h.http.post('/v1/auth/otp/verify').send({ challengeId, code: c });
    try {
      await h.prisma.setting.upsert({
        where: key,
        update: { value },
        create: { key: 'otp.reviewer', scopeType: 'GLOBAL', scopeId: '*', value },
      });
      settings.invalidate();
      for (const id of [email, phone]) {
        const s = await send(id).expect(200);
        expect(s.body.devCode).toBeUndefined();
        const row = await h.prisma.otpChallenge.findUnique({ where: { id: s.body.challengeId } });
        expect(row?.provider).toBe('REVIEWER');
        expect((await verify(s.body.challengeId, '111111')).body.error.code).toBe('OTP_INVALID');
        await verify(s.body.challengeId, code).expect(200);
      }
      // One digit away: normal country rules, no fixed code.
      expect((await send(other)).status).toBe(422);
      // Another account never accepts it.
      const real = await send(uniquePhone()).expect(200);
      expect((await verify(real.body.challengeId, code)).body.error.code).toBe('OTP_INVALID');
      // Switched off: the phone is an ordinary foreign number again.
      await h.prisma.setting.update({ where: key, data: { value: { ...value, enabled: false } } });
      settings.invalidate();
      expect((await send(phone)).status).toBe(422);
    } finally {
      if (before) await h.prisma.setting.update({ where: key, data: { value: before.value! } });
      else await h.prisma.setting.deleteMany({ where: { key: 'otp.reviewer' } });
      settings.invalidate();
    }
  });

  it('email outside India works; SMS is refused for a non-IN country', async () => {
    await h.http
      .post('/v1/auth/otp/send')
      .send({ identifier: uniqueEmail('us'), purpose: 'LOGIN', countryCode: 'US' })
      .expect(200);
    const r = await h.http
      .post('/v1/auth/otp/send')
      .send({ identifier: '+14155550123', purpose: 'LOGIN' });
    expect(r.status).toBe(422);
  });

  it('never issues a session without a verified code', async () => {
    const phone = uniquePhone();
    const send = await h.http
      .post('/v1/auth/otp/send')
      .send({ identifier: phone, purpose: 'LOGIN' })
      .expect(200);
    const wrong = codeFor(phone) === '000000' ? '111111' : '000000';
    const r = await h.http
      .post('/v1/auth/otp/verify')
      .send({ challengeId: send.body.challengeId, code: wrong });
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe('OTP_INVALID');
    expect(r.body.accessToken).toBeUndefined();
    expect(await h.prisma.userIdentifier.count({ where: { value: phone } })).toBe(0);
    // unknown challenge
    const r2 = await h.http
      .post('/v1/auth/otp/verify')
      .send({ challengeId: 'nope', code: '123456' });
    expect([400, 404]).toContain(r2.status);
    // protected routes need a token
    await h.http.get('/v1/me').expect(401);
    await h.http.get('/v1/me').set('Authorization', 'Bearer not.a.jwt').expect(401);
    // the code can't be reused after a successful verify
    const ok = await h.http
      .post('/v1/auth/otp/verify')
      .send({ challengeId: send.body.challengeId, code: codeFor(phone) })
      .expect(200);
    expect(ok.body.accessToken).toBeTruthy();
    const replay = await h.http
      .post('/v1/auth/otp/verify')
      .send({ challengeId: send.body.challengeId, code: codeFor(phone) });
    expect(replay.status).toBeGreaterThanOrEqual(400);
  });

  it('locks the identifier after 5 wrong codes (even the right code is refused)', async () => {
    const phone = uniquePhone();
    const send = await h.http
      .post('/v1/auth/otp/send')
      .send({ identifier: phone, purpose: 'LOGIN' })
      .expect(200);
    const right = codeFor(phone);
    const wrong = right === '999999' ? '888888' : '999999';
    const statuses: number[] = [];
    let last: { error: { code: string; details?: { attemptsRemaining?: number } } } | undefined;
    for (let i = 0; i < 5; i++) {
      const r = await h.http
        .post('/v1/auth/otp/verify')
        .send({ challengeId: send.body.challengeId, code: wrong });
      statuses.push(r.status);
      last = r.body;
    }
    expect(statuses.slice(0, 4)).toEqual([400, 400, 400, 400]);
    expect(statuses[4]).toBe(423);
    expect(last?.error.code).toBe('LOCKED');
    const after = await h.http
      .post('/v1/auth/otp/verify')
      .send({ challengeId: send.body.challengeId, code: right });
    expect(after.status).toBe(423);
    // sending a new code is refused while locked
    const resend = await h.http
      .post('/v1/auth/otp/send')
      .send({ identifier: phone, purpose: 'LOGIN' });
    expect(resend.status).toBe(423);
    expect(resend.headers['retry-after']).toBeDefined();
    expect(await h.prisma.userIdentifier.count({ where: { value: phone } })).toBe(0);
  });

  it('rotates refresh tokens and revokes the session when an old one is reused', async () => {
    const s = await login(h, uniquePhone());
    const r1 = await h.http
      .post('/v1/auth/refresh')
      .send({ refreshToken: s.refreshToken })
      .expect(200);
    expect(r1.body.refreshToken).not.toBe(s.refreshToken);
    await h.http.get('/v1/me').set('Authorization', `Bearer ${r1.body.accessToken}`).expect(200);
    const r2 = await h.http
      .post('/v1/auth/refresh')
      .send({ refreshToken: r1.body.refreshToken })
      .expect(200);

    // reuse of the FIRST token (already rotated) => whole family revoked
    const reuse = await h.http.post('/v1/auth/refresh').send({ refreshToken: s.refreshToken });
    expect(reuse.status).toBe(401);
    // the newest token is now dead too, and so are access tokens of that session
    const dead = await h.http.post('/v1/auth/refresh').send({ refreshToken: r2.body.refreshToken });
    expect(dead.status).toBe(401);
    await h.http.get('/v1/me').set('Authorization', `Bearer ${r2.body.accessToken}`).expect(401);
    expect(
      await h.prisma.auditLog.count({
        where: { action: 'auth.refresh.reuse_detected', actorUserId: s.userId },
      }),
    ).toBeGreaterThanOrEqual(1);
  });

  it('two renewals at the same moment keep the user signed in; a late repeat does not', async () => {
    const s = await login(h, uniquePhone());
    const renew = (refreshToken: string) => h.http.post('/v1/auth/refresh').send({ refreshToken });
    const both = await Promise.all([1, 2, 3].map(() => renew(s.refreshToken)));
    expect(both.map((r) => r.status)).toEqual([200, 200, 200]);
    for (const r of both)
      await h.http.get('/v1/me').set('Authorization', `Bearer ${r.body.accessToken}`).expect(200);
    // The same token again after the short window counts as theft and ends the session.
    await h.prisma.refreshToken.updateMany({
      where: { session: { userId: s.userId }, usedAt: { not: null } },
      data: { usedAt: new Date(Date.now() - 60_000) },
    });
    await renew(s.refreshToken).expect(401);
    await h.http
      .get('/v1/me')
      .set('Authorization', `Bearer ${both[0]!.body.accessToken}`)
      .expect(401);
  });

  it('logout ends the session', async () => {
    const s = await login(h, uniquePhone());
    await h.http.post('/v1/auth/logout').set(s.auth).send({}).expect(204);
    await h.http.get('/v1/me').set(s.auth).expect(401);
    expect(
      (await h.http.post('/v1/auth/refresh').send({ refreshToken: s.refreshToken })).status,
    ).toBe(401);
  });

  it('links a second identifier with OTPs to both; a verified identifier of another account is refused', async () => {
    const phone = uniquePhone();
    const s = await login(h, phone);
    const email = uniqueEmail('link');
    const start = await h.http
      .post('/v1/me/identifiers')
      .set(s.auth)
      .send({ identifier: email })
      .expect(200);
    expect(start.body.replacesExisting).toBe(false);
    const done = await h.http
      .post('/v1/me/identifiers/verify')
      .set(s.auth)
      .send({
        newChallengeId: start.body.newChallenge.challengeId,
        newCode: codeFor(email),
        currentChallengeId: start.body.currentChallenge.challengeId,
        currentCode: codeFor(phone),
      })
      .expect(200);
    expect(done.body.identifiers.map((i: { type: string }) => i.type).sort()).toEqual([
      'EMAIL',
      'PHONE',
    ]);

    const other = await login(h, uniquePhone());
    const taken = await h.http
      .post('/v1/me/identifiers')
      .set(other.auth)
      .send({ identifier: email });
    expect(taken.status).toBe(409);
    expect(taken.body.error.code).toBe('IDENTIFIER_TAKEN');
  });
});
