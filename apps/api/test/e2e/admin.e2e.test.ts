/**
 * Admin: pricing draft -> preview -> publish with an effective date; workflow
 * draft validation + publish gate; OTA manifest + version check; permission denials.
 */
import { createHash, generateKeyPairSync, createVerify } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Harness, type Session, startApp, TEST_DB } from './harness';
import { clinic, staff } from './helpers';

const suite = TEST_DB ? describe : describe.skip;
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const PEM = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

suite('admin (e2e)', () => {
  let h: Harness;
  let admin: Session;
  let finance: Session;
  let designer: Session;
  let owner: Session;
  let orgId: string;

  beforeAll(async () => {
    h = await startApp({ EXPO_OTA_PRIVATE_KEY: PEM, EXPO_OTA_KEY_ID: 'e2e' });
    admin = await staff(h, 'SUPER_ADMIN');
    finance = await staff(h, 'FINANCE');
    designer = await staff(h, 'DESIGNER', { skills: ['crown_bridge'] });
    ({ owner, orgId } = await clinic(h, 'Admin Clinic'));
  });
  afterAll(async () => {
    await h?.close();
  });

  it('pricing: draft -> preview -> publish respects the effective date', async () => {
    const quote = async () =>
      (
        await h.http
          .post('/v1/quote')
          .set(owner.auth)
          .set('x-org-id', orgId)
          .send({ caseTypeCode: 'CROWN', tierCode: 'STANDARD', teeth: [36] })
          .expect(200)
      ).body.totalMinor as number;
    const before = await quote();
    const sets = await h.http
      .get('/v1/admin/pricing/rule-sets')
      .query({ currency: 'INR' })
      .set(admin.auth)
      .expect(200);
    const live = sets.body.find(
      (s: { code: string; status: string }) => s.code === 'INR-DEFAULT' && s.status === 'PUBLISHED',
    );
    expect(live).toBeTruthy();

    // Future-dated draft copying the live book + a +10% modifier for this org only (other suites unaffected).
    const future = new Date(Date.now() + 7 * 86_400_000);
    const draft = await h.http
      .post('/v1/admin/pricing/rule-sets')
      .set(admin.auth)
      .send({
        code: 'INR-DEFAULT',
        currency: 'INR',
        effectiveFrom: future.toISOString(),
        copyFromLatest: true,
        notes: 'e2e future',
      })
      .expect(201);
    expect(draft.body.status).toBe('DRAFT');
    expect(draft.body.version).toBeGreaterThan(live.version);
    const full = await h.http
      .get(`/v1/admin/pricing/rule-sets/${draft.body.id}`)
      .set(admin.auth)
      .expect(200);
    const rules = [
      ...full.body.rules.map(({ id: _id, ...r }: { id: string }) => r),
      {
        kind: 'MODIFIER',
        code: 'E2E_ORG_UPLIFT',
        label: 'E2E uplift',
        organizationId: orgId,
        adjustmentBps: 1000,
        priority: 50,
      },
    ];
    await h.http
      .put(`/v1/admin/pricing/rule-sets/${draft.body.id}`)
      .set(admin.auth)
      .send({ rules })
      .expect(200);
    const prev = await h.http
      .post(`/v1/admin/pricing/rule-sets/${draft.body.id}/preview`)
      .set(admin.auth)
      .send({ caseTypeCode: 'CROWN', tierCode: 'STANDARD', organizationId: orgId })
      .expect(200);
    expect(prev.body.totalMinor).toBeGreaterThan(prev.body.publishedTotalMinor);
    // finance can view prices but not edit them
    expect(
      (
        await h.http
          .post(`/v1/admin/pricing/rule-sets/${draft.body.id}/publish`)
          .set(designer.auth)
          .send({})
      ).status,
    ).toBe(403);

    await h.http
      .post(`/v1/admin/pricing/rule-sets/${draft.body.id}/publish`)
      .set(admin.auth)
      .send({ reason: 'e2e' })
      .expect(200);
    expect(await quote()).toBe(before); // not effective yet
    // published sets are immutable
    expect(
      (
        await h.http
          .put(`/v1/admin/pricing/rule-sets/${draft.body.id}`)
          .set(admin.auth)
          .send({ notes: 'x' })
      ).status,
    ).toBeGreaterThanOrEqual(400);

    // Same change effective now -> quotes change for this org only.
    const now = await h.http
      .post('/v1/admin/pricing/rule-sets')
      .set(admin.auth)
      .send({
        code: 'INR-DEFAULT',
        currency: 'INR',
        effectiveFrom: new Date(Date.now() - 60_000).toISOString(),
        copyFromLatest: true,
      })
      .expect(201);
    await h.http
      .post(`/v1/admin/pricing/rule-sets/${now.body.id}/publish`)
      .set(admin.auth)
      .send({})
      .expect(200);
    const after = await quote();
    expect(after).toBeGreaterThan(before);
    const other = await clinic(h, 'Unaffected Clinic');
    const otherQuote = await h.http
      .post('/v1/quote')
      .set(other.owner.auth)
      .send({ caseTypeCode: 'CROWN', tierCode: 'STANDARD', teeth: [36] })
      .expect(200);
    expect(otherQuote.body.totalMinor).toBe(before);

    // Clean up: archive both, the original book is live again.
    await h.http
      .post(`/v1/admin/pricing/rule-sets/${now.body.id}/archive`)
      .set(admin.auth)
      .send({})
      .expect(200);
    await h.http
      .post(`/v1/admin/pricing/rule-sets/${draft.body.id}/archive`)
      .set(admin.auth)
      .send({})
      .expect(200);
    expect(await quote()).toBe(before);
    const logs = await h.http
      .get('/v1/admin/audit-logs')
      .query({ action: 'pricing' })
      .set(admin.auth)
      .expect(200);
    expect(logs.body.items.map((l: { action: string }) => l.action)).toEqual(
      expect.arrayContaining(['pricing.published', 'pricing.archived']),
    );
  });

  it('workflows: invalid drafts are rejected, a valid one publishes', async () => {
    const list = await h.http.get('/v1/admin/workflows').set(admin.auth).expect(200);
    const live = list.body.find(
      (w: { code: string; active: boolean }) => w.code === 'CASE_DEFAULT' && w.active,
    );
    const def = (await h.http.get(`/v1/admin/workflows/${live.id}`).set(admin.auth).expect(200))
      .body.definition;

    const draft = await h.http
      .post('/v1/admin/workflows')
      .set(admin.auth)
      .send({ code: 'E2E_FLOW', caseTypeCode: 'SMILE_DESIGN', definition: def })
      .expect(201);
    expect(draft.body).toMatchObject({ status: 'DRAFT', active: false });

    type T = { from: string; to: string; permissions: string[]; system: boolean };
    const broken = {
      ...def,
      transitions: [
        ...def.transitions.filter((t: T) => !(t.to === 'FILES_RELEASED')),
        { from: 'APPROVED', to: 'FILES_RELEASED', permissions: ['case.release'], system: false },
        { from: 'DRAFT', to: 'CANCELLED', permissions: [], system: false },
      ],
      steps: def.steps.map((s: { code: string }) =>
        s.code === 'PAYMENT' ? { ...s, enabled: false } : s,
      ),
    };
    await h.http
      .put(`/v1/admin/workflows/${draft.body.id}`)
      .set(admin.auth)
      .send({ definition: broken })
      .expect(200);
    const v = await h.http
      .post(`/v1/admin/workflows/${draft.body.id}/validate`)
      .set(admin.auth)
      .expect(200);
    expect(v.body.valid).toBe(false);
    const msgs = v.body.errors.map((e: { message: string }) => e.message).join('\n');
    expect(msgs).toContain('FILES_RELEASED may only be entered from PAID');
    expect(msgs).toContain('no permissions');
    expect(msgs).toContain('Locked step PAYMENT');
    const pub = await h.http
      .post(`/v1/admin/workflows/${draft.body.id}/publish`)
      .set(admin.auth)
      .send({});
    expect(pub.status).toBe(422);

    // A dead end is caught too
    const deadEnd = { ...def, transitions: def.transitions.filter((t: T) => t.from !== 'IN_QC') };
    await h.http
      .put(`/v1/admin/workflows/${draft.body.id}`)
      .set(admin.auth)
      .send({ definition: deadEnd })
      .expect(200);
    const v2 = await h.http
      .post(`/v1/admin/workflows/${draft.body.id}/validate`)
      .set(admin.auth)
      .expect(200);
    expect(
      v2.body.errors.some((e: { message: string }) => e.message.includes('IN_QC is a dead end')),
    ).toBe(true);

    await h.http
      .put(`/v1/admin/workflows/${draft.body.id}`)
      .set(admin.auth)
      .send({ definition: def })
      .expect(200);
    expect(
      (
        await h.http
          .post(`/v1/admin/workflows/${draft.body.id}/validate`)
          .set(admin.auth)
          .expect(200)
      ).body,
    ).toMatchObject({ valid: true, errors: [] });
    const ok = await h.http
      .post(`/v1/admin/workflows/${draft.body.id}/publish`)
      .set(admin.auth)
      .send({ reason: 'e2e' })
      .expect(200);
    expect(ok.body).toMatchObject({ status: 'PUBLISHED', active: true });
    // published versions are read-only
    expect(
      (
        await h.http
          .put(`/v1/admin/workflows/${draft.body.id}`)
          .set(admin.auth)
          .send({ definition: def })
      ).status,
    ).toBeGreaterThanOrEqual(400);
    // Retire it again so it doesn't route later suites' cases.
    await h.prisma.workflowDefinition.update({
      where: { id: draft.body.id },
      data: { active: false },
    });
  });

  it('OTA: version check, signed manifest, rollout and rollback', async () => {
    // version gate
    expect(
      (
        await h.http
          .put('/v1/admin/app-versions/android')
          .set(admin.auth)
          .send({ latestBuild: 10, minSupportedBuild: 12 })
      ).status,
    ).toBe(400);
    await h.http
      .put('/v1/admin/app-versions/android')
      .set(admin.auth)
      .send({
        latestBuild: 20,
        latestVersionName: '1.2.0',
        latestIsLive: true,
        minSupportedBuild: 15,
        storeUrl: 'https://play.google.com/store/apps/details?id=dentaforge',
      })
      .expect(200);
    const vc = (build: number) =>
      h.http.get('/v1/app/version-check').query({ platform: 'android', build });
    expect((await vc(20).expect(200)).body.status).toBe('ok');
    expect((await vc(17).expect(200)).body).toMatchObject({
      status: 'soft',
      native: { updateAvailable: true, forced: false },
    });
    const forced = await vc(14).expect(200);
    expect(forced.body).toMatchObject({ status: 'force', native: { forced: true } });
    expect(forced.headers['cache-control']).toContain('no-store');

    const rv = `e2e-${Date.now()}`;
    const mh = (extra: Record<string, string> = {}) =>
      h.http
        .get('/v1/updates/manifest')
        .set({
          'expo-protocol-version': '1',
          'expo-platform': 'android',
          'expo-runtime-version': rv,
          'expo-expect-signature': 'sig, keyid="e2e", alg="rsa-v1_5-sha256"',
          ...extra,
        })
        .buffer(true)
        .parse((res, cb) => {
          let s = '';
          res.on('data', (d: Buffer) => (s += d.toString('utf8')));
          res.on('end', () => cb(null, s));
        });
    const none = await mh().expect(200);
    expect(none.body as string).toContain('noUpdateAvailable');
    expect(
      (await h.http.get('/v1/updates/manifest').set({ 'expo-runtime-version': rv })).status,
    ).toBe(400);

    // upload a bundle (content-addressed) and publish at 100%
    const bundle = Buffer.from(`console.log("e2e ${rv}")`);
    const sha = createHash('sha256').update(bundle).digest('hex');
    const pre = await h.http
      .post('/v1/admin/ota/assets/presign')
      .set(admin.auth)
      .send({
        files: [
          { sha256Hex: sha, contentType: 'application/javascript', fileExtension: '.bundle' },
        ],
      })
      .expect(200);
    const f = pre.body.files[0];
    const u = new URL(f.uploadUrl);
    await h.http.put(`${u.pathname}${u.search}`).set(f.headers).send(bundle).expect(200);
    // unpublished asset key is rejected
    expect(
      (
        await h.http
          .post('/v1/admin/ota/releases')
          .set(admin.auth)
          .send({
            runtimeVersion: rv,
            platform: 'android',
            assets: [
              {
                storageKey: 'ota/assets/missing.bundle',
                hash: 'x'.repeat(43),
                key: 'a'.repeat(32),
                contentType: 'application/javascript',
                fileExtension: '.bundle',
                isLaunchAsset: true,
              },
            ],
          })
      ).status,
    ).toBe(422);
    const rel = await h.http
      .post('/v1/admin/ota/releases')
      .set(admin.auth)
      .send({
        runtimeVersion: rv,
        platform: 'android',
        message: 'e2e',
        publish: true,
        assets: [
          {
            storageKey: f.storageKey,
            hash: createHash('sha256').update(bundle).digest('base64url'),
            key: createHash('md5').update(bundle).digest('hex'),
            contentType: 'application/javascript',
            fileExtension: '.bundle',
            isLaunchAsset: true,
          },
        ],
      })
      .expect(201);
    expect(rel.body).toMatchObject({ status: 'PUBLISHED', rolloutPercent: 100, assetCount: 1 });

    const m = await mh().expect(200);
    expect(m.headers['content-type']).toMatch(/^multipart\/mixed; boundary=/);
    expect(m.headers['expo-protocol-version']).toBe('1');
    const text = m.body as string;
    const sigHeader = /expo-signature: sig="([^"]+)", keyid="e2e", alg="rsa-v1_5-sha256"/.exec(
      text,
    );
    expect(sigHeader).toBeTruthy();
    const manifestJson = /\r\n\r\n(\{.*\})\r\n--/s.exec(text)![1]!;
    const manifest = JSON.parse(manifestJson);
    expect(manifest).toMatchObject({
      id: rel.body.id,
      runtimeVersion: rv,
      launchAsset: { hash: createHash('sha256').update(bundle).digest('base64url') },
    });
    expect(
      createVerify('RSA-SHA256').update(manifestJson).verify(publicKey, sigHeader![1]!, 'base64'),
    ).toBe(true);
    // asset URL redirects to a signed download
    const assetPath = new URL(manifest.launchAsset.url).pathname;
    const redirect = await h.http.get(assetPath).expect(302);
    expect(redirect.headers.location).toBeTruthy();
    // already on it -> no update
    expect(
      (await mh({ 'expo-current-update-id': rel.body.id }).expect(200)).body as string,
    ).toContain('noUpdateAvailable');
    // 0% rollout -> nobody gets it
    await h.http
      .post(`/v1/admin/ota/releases/${rel.body.id}/percent`)
      .set(admin.auth)
      .send({ rolloutPercent: 0 })
      .expect(200);
    expect((await mh().expect(200)).body as string).toContain('noUpdateAvailable');
    await h.http
      .post(`/v1/admin/ota/releases/${rel.body.id}/percent`)
      .set(admin.auth)
      .send({ rolloutPercent: 100 })
      .expect(200);
    // rollback with no earlier update archives the live one -> nothing to serve
    await h.http
      .post('/v1/admin/ota/rollback')
      .set(admin.auth)
      .send({ platform: 'android', runtimeVersion: rv, reason: 'e2e' })
      .expect(200);
    expect((await mh().expect(200)).body as string).toContain('noUpdateAvailable');
    // an explicit ROLLBACK release -> rollBackToEmbedded directive (signed)
    await h.http
      .post('/v1/admin/ota/releases')
      .set(admin.auth)
      .send({ runtimeVersion: rv, platform: 'android', kind: 'ROLLBACK', publish: true })
      .expect(201);
    const rb = (await mh().expect(200)).body as string;
    expect(rb).toContain('rollBackToEmbedded');
    expect(rb).toContain('expo-signature: sig=');
    // ota version info in version-check
    expect((await vc(20).query({ runtimeVersion: rv })).body.ota).toBeTruthy();
  });

  it('denies admin APIs to customers, designers and under-privileged staff', async () => {
    const forbidden: [Session, string, string][] = [
      [owner, 'get', '/v1/admin/dashboard'],
      [owner, 'get', '/v1/admin/users'],
      [owner, 'get', '/v1/admin/payments'],
      [owner, 'get', '/v1/designer/queue'],
      [owner, 'get', '/v1/qc/queue'],
      [designer, 'get', '/v1/admin/designer-earnings'],
      [designer, 'post', '/v1/admin/pricing/rule-sets'],
      [designer, 'get', '/v1/admin/monitoring/errors'],
      [finance, 'post', '/v1/admin/workflows'],
      [finance, 'put', '/v1/admin/roles/ADMIN'],
      [finance, 'put', '/v1/admin/app-versions/ios'],
      [designer, 'post', '/v1/admin/subscriptions/renew-due'],
    ];
    for (const [s, method, url] of forbidden) {
      const r = await (
        h.http as unknown as Record<string, (u: string) => import('supertest').Test>
      )[method]!(url)
        .set(s.auth)
        .send({});
      expect({ url, status: r.status }).toEqual({ url, status: 403 });
    }
    // unauthenticated
    expect((await h.http.get('/v1/admin/dashboard')).status).toBe(401);
    // staff with the right permission get through
    await h.http.get('/v1/admin/dashboard').set(admin.auth).expect(200);
    await h.http.get('/v1/admin/payments').set(finance.auth).expect(200);
    await h.http.get('/v1/admin/monitoring/health').set(admin.auth).expect(200);
    // SUPER_ADMIN is immutable; a role edit needs role.edit
    expect(
      (
        await h.http
          .put('/v1/admin/roles/SUPER_ADMIN')
          .set(admin.auth)
          .send({ name: 'x', permissions: [] })
      ).status,
    ).toBeGreaterThanOrEqual(400);
    // a suspended user loses their session
    await h.http
      .patch(`/v1/admin/users/${designer.userId}`)
      .set(admin.auth)
      .send({ status: 'SUSPENDED', reason: 'e2e' })
      .expect(200);
    expect((await h.http.get('/v1/me').set(designer.auth)).status).toBe(401);
  });
});
