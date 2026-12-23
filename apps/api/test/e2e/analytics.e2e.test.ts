/**
 * Event layer (e2e): POST /v1/events ingest (batching, dedupe, PII strip, bot
 * filter, consent, auth attach, server-only refusal), rate limits, sign-up
 * attribution, server-side conversion emission from the real business paths,
 * retention and the admin analytics endpoints.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AnalyticsService } from '../../src/modules/analytics/analytics.service';
import { codeFor, type Harness, startApp, TEST_DB, uniquePhone } from './harness';
import { clinic, staff, toPreviewReady } from './helpers';

const suite = TEST_DB ? describe : describe.skip;
const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const BOT = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';

const id = () => randomUUID().replace(/-/g, '');
const ev = (name: string, properties: Record<string, unknown> = {}, path = '/') => ({
  id: id(),
  name,
  properties,
  occurredAt: new Date().toISOString(),
  path,
});
const batch = (anonymousId: string, events: unknown[], extra: Record<string, unknown> = {}) => ({
  anonymousId,
  platform: 'web',
  consent: { analytics: true, marketing: false },
  events,
  ...extra,
});

suite('analytics event layer (e2e)', () => {
  let h: Harness;

  beforeAll(async () => {
    h = await startApp();
  });
  afterAll(async () => {
    await h?.close();
  });

  it('ingests anonymous marketing events, strips PII and unknown keys, dedupes retries', async () => {
    const anon = id();
    const e1 = ev('cta_click', { cta: 'hero_start', placement: 'hero', email: 'a@b.co' }, '/');
    const e2 = ev('page_view', { path: '/app/cases/clx9k2m3n4o5p6q7r8s9t0u1v?x=1' }, '/pricing');
    const body = batch(anon, [e1, e2, ev('order_submitted', { case_id: 'x' })], {
      meta: { touch: { source: 'google', medium: 'cpc', gclid: 'Cj0secret', landingPath: '/lp' } },
    });
    const r = await h.http.post('/v1/events').set('user-agent', UA).send(body).expect(202);
    expect(r.body).toMatchObject({ accepted: 2, rejected: 1, sessionId: expect.any(String) });
    // Retry of the same batch: idempotent by client event id.
    const again = await h.http
      .post('/v1/events')
      .set('user-agent', UA)
      .send({ ...body, sessionId: r.body.sessionId })
      .expect(202);
    expect(again.body.accepted).toBe(0);
    expect(again.body.sessionId).toBe(r.body.sessionId);

    const rows = await h.prisma.analyticsEvent.findMany({ where: { anonymousId: anon } });
    expect(rows).toHaveLength(2);
    const cta = rows.find((x) => x.name === 'cta_click')!;
    expect(cta.properties).toEqual({ cta: 'hero_start', placement: 'hero' });
    expect(cta.userId).toBeNull();
    expect(cta.category).toBe('MARKETING');
    const pv = rows.find((x) => x.name === 'page_view')!;
    expect(pv.properties).toEqual({ path: '/app/cases/:id' });
    // No marketing consent → click id never stored.
    const s = await h.prisma.analyticsSession.findUniqueOrThrow({
      where: { id: r.body.sessionId },
    });
    expect(s).toMatchObject({
      utmSource: 'google',
      utmMedium: 'cpc',
      gclid: null,
      uaBrowser: 'Chrome',
    });
  });

  it('drops bots and batches sent without analytics consent', async () => {
    const anon = id();
    const bot = await h.http
      .post('/v1/events')
      .set('user-agent', BOT)
      .send(batch(anon, [ev('page_view', { path: '/' })]))
      .expect(202);
    expect(bot.body).toMatchObject({ accepted: 0, rejected: 1, sessionId: null });
    const noConsent = await h.http
      .post('/v1/events')
      .set('user-agent', UA)
      .send({ ...batch(anon, [ev('page_view')]), consent: { analytics: false, marketing: false } })
      .expect(202);
    expect(noConsent.body.accepted).toBe(0);
    expect(await h.prisma.analyticsEvent.count({ where: { anonymousId: anon } })).toBe(0);
    expect(await h.prisma.analyticsSession.count({ where: { anonymousId: anon } })).toBe(0);
    await h.http.post('/v1/events').set('user-agent', UA).send({ events: [] }).expect(400);
  });

  it('attaches userId/orgId with a valid session; app events need one', async () => {
    const { owner, orgId } = await clinic(h, 'Analytics Clinic');
    const anon = id();
    const anonOnly = await h.http
      .post('/v1/events')
      .set('user-agent', UA)
      .send(batch(anon, [ev('order_started', { case_type: 'CROWN' })]))
      .expect(202);
    expect(anonOnly.body.accepted).toBe(0);
    const r = await h.http
      .post('/v1/events')
      .set('user-agent', UA)
      .set(owner.auth)
      .set('x-org-id', orgId)
      .send(batch(anon, [ev('order_started', { case_type: 'CROWN', tier: 'STANDARD' })]))
      .expect(202);
    expect(r.body.accepted).toBe(1);
    const row = await h.prisma.analyticsEvent.findFirstOrThrow({
      where: { anonymousId: anon, name: 'order_started' },
    });
    expect(row).toMatchObject({ userId: owner.userId, orgId, source: 'web' });
    // A stale/invalid token degrades to anonymous rather than failing the batch.
    const stale = await h.http
      .post('/v1/events')
      .set('user-agent', UA)
      .set('Authorization', 'Bearer not-a-jwt')
      .send(batch(anon, [ev('faq_expand', { faq: 'turnaround' })]))
      .expect(202);
    expect(stale.body.accepted).toBe(1);
  });

  it('persists first/last-touch attribution at sign-up and links the first org', async () => {
    const anon = id();
    const first = await h.http
      .post('/v1/events')
      .set('user-agent', UA)
      .send({
        ...batch(anon, [ev('page_view', { path: '/lp/crowns' }, '/lp/crowns')]),
        consent: { analytics: true, marketing: true },
        meta: {
          touch: {
            source: 'google',
            medium: 'cpc',
            campaign: 'crowns_q1',
            gclid: 'Cj0KCQ_test',
            landingPath: '/lp/crowns',
          },
        },
      })
      .expect(202);
    // A later visit from LinkedIn (new session), then direct.
    await h.http
      .post('/v1/events')
      .set('user-agent', UA)
      .send({
        ...batch(anon, [ev('pricing_view', { plan: 'PRO' })]),
        meta: { touch: { source: 'linkedin', medium: 'social', landingPath: '/pricing' } },
      })
      .expect(202);
    const direct = await h.http
      .post('/v1/events')
      .set('user-agent', UA)
      .send(batch(anon, [ev('cta_click', { cta: 'signup' })]))
      .expect(202);

    const phone = uniquePhone();
    const send = await h.http
      .post('/v1/auth/otp/send')
      .send({ identifier: phone, purpose: 'LOGIN' })
      .expect(200);
    const v = await h.http
      .post('/v1/auth/otp/verify')
      .send({
        challengeId: send.body.challengeId,
        code: codeFor(phone),
        device: { platform: 'web' },
        analytics: { anonymousId: anon, sessionId: direct.body.sessionId },
      })
      .expect(200);
    expect(v.body.isNewUser).toBe(true);
    const me = await h.http
      .get('/v1/me')
      .set('Authorization', `Bearer ${v.body.accessToken}`)
      .expect(200);

    const a = await h.prisma.marketingAttribution.findUniqueOrThrow({
      where: { userId: me.body.id },
    });
    expect(a).toMatchObject({
      firstSource: 'google',
      firstMedium: 'cpc',
      firstCampaign: 'crowns_q1',
      firstGclid: 'Cj0KCQ_test',
      firstLandingPath: '/lp/crowns',
      lastSource: 'linkedin',
      lastMedium: 'social',
      signupPlatform: 'web',
      orgId: null,
    });
    // The visitor's anonymous sessions now belong to the account.
    const s = await h.prisma.analyticsSession.findUniqueOrThrow({
      where: { id: first.body.sessionId },
    });
    expect(s.userId).toBe(me.body.id);
    // Server-side auth conversions.
    const names = (
      await h.prisma.analyticsEvent.findMany({ where: { userId: me.body.id, source: 'server' } })
    ).map((e) => e.name);
    expect(names).toEqual(expect.arrayContaining(['signup_completed', 'login_success']));

    const org = await h.http
      .post('/v1/orgs')
      .set('Authorization', `Bearer ${v.body.accessToken}`)
      .send({
        typeCode: 'CLINIC',
        displayName: 'Attr Clinic',
        countryCode: 'IN',
        billingCurrency: 'INR',
      })
      .expect(201);
    const linked = await h.prisma.marketingAttribution.findUniqueOrThrow({
      where: { userId: me.body.id },
    });
    expect(linked.orgId).toBe(org.body.id);
  });

  it('emits conversions from the business code paths, once each', async () => {
    const ops = await staff(h, 'ADMIN');
    const { owner, orgId } = await clinic(h, 'Conversion Clinic');
    const c = await toPreviewReady(h, owner, orgId, ops);
    await h.http
      .post(`/v1/cases/${c.id}/approve`)
      .set(owner.auth)
      .send({ designVersionId: c.versionId })
      .expect(200);
    const pay = await h.http
      .post('/v1/payments')
      .set(owner.auth)
      .set('x-org-id', orgId)
      .send({ caseIds: [c.id] })
      .expect(201);
    for (let i = 0; i < 2; i++)
      await h.http.post(`/v1/payments/${pay.body.id}/confirm`).set(owner.auth).send({}).expect(200);
    for (let i = 0; i < 2; i++)
      await h.http.get(`/v1/cases/${c.id}/bundle`).set(owner.auth).expect(200);

    const rows = await h.prisma.analyticsEvent.findMany({ where: { orgId, source: 'server' } });
    const by = (n: string) => rows.filter((r) => r.name === n);
    expect(by('order_submitted')).toHaveLength(1);
    expect(by('order_submitted')[0]!.properties).toMatchObject({
      case_id: c.id,
      case_type: 'CROWN',
      tier: 'STANDARD',
      first_order: true,
      currency: 'INR',
    });
    expect(by('order_submitted')[0]!.userId).toBe(owner.userId);
    expect(by('design_approved')).toHaveLength(1);
    expect(by('design_approved')[0]!.properties).toMatchObject({ case_id: c.id, version: 1 });
    expect(by('payment_captured')).toHaveLength(1);
    expect(by('payment_captured')[0]).toMatchObject({ userId: owner.userId });
    expect(by('payment_captured')[0]!.properties).toMatchObject({
      payment_id: pay.body.id,
      purpose: 'CASES',
      value_minor: pay.body.amountMinor,
      currency: 'INR',
    });
    expect(by('files_downloaded')).toHaveLength(1);
    expect(by('files_downloaded')[0]!.properties).toMatchObject({ case_id: c.id, mode: 'bundle' });
    // Server events carry ids only — never the patient reference.
    expect(JSON.stringify(rows.map((r) => r.properties))).not.toContain('PT-E2E');

    // Admin analytics (report.view, platform scope) sees the funnel; customers can't.
    const today = new Date().toISOString().slice(0, 10);
    const ov = await h.http
      .get('/v1/admin/analytics/overview')
      .query({ from: today, to: today })
      .set(ops.auth)
      .expect(200);
    const step = (k: string) => ov.body.funnel.find((f: { key: string }) => f.key === k).count;
    expect(step('first_orders')).toBeGreaterThanOrEqual(1);
    expect(step('approved')).toBeGreaterThanOrEqual(1);
    expect(step('paid')).toBeGreaterThanOrEqual(1);
    await h.http
      .get('/v1/admin/analytics/overview')
      .query({ from: today, to: today })
      .set(owner.auth)
      .expect(403);
    const acq = await h.http
      .get('/v1/admin/analytics/acquisition')
      .query({ from: today, to: today })
      .set(ops.auth)
      .expect(200);
    expect(acq.body.rows.some((r: { source: string }) => r.source === 'google')).toBe(true);
    await h.http
      .get('/v1/admin/analytics/top')
      .query({ from: today, to: today })
      .set(ops.auth)
      .expect(200);
    const list = await h.http
      .get('/v1/admin/analytics/events')
      .query({ from: today, to: today, name: 'payment_captured', limit: 1 })
      .set(ops.auth)
      .expect(200);
    expect(list.body.rows).toHaveLength(1);
    const csv = await h.http
      .get('/v1/admin/analytics/events/export')
      .query({ from: today, to: today, orgId })
      .set(ops.auth)
      .expect(200);
    expect(csv.headers['content-type']).toMatch(/text\/csv/);
    expect(csv.text).toContain('order_submitted');
  });

  it('purges raw events and sessions older than retention.analyticsDays', async () => {
    const old = new Date(Date.now() - 400 * 86_400_000);
    const s = await h.prisma.analyticsSession.create({
      data: { anonymousId: id(), platform: 'web', startedAt: old, lastSeenAt: old },
    });
    await h.prisma.analyticsEvent.create({
      data: {
        eventId: `t:${id()}`,
        name: 'page_view',
        category: 'NAVIGATION',
        source: 'web',
        sessionId: s.id,
        catalogueVersion: 1,
        occurredAt: old,
      },
    });
    const r = await h.app.get(AnalyticsService).purge();
    expect(r.days).toBe(395);
    expect(r.events).toBeGreaterThanOrEqual(1);
    expect(await h.prisma.analyticsSession.count({ where: { id: s.id } })).toBe(0);
  });
});

suite('analytics ingest rate limits (e2e)', () => {
  let h: Harness;
  beforeAll(async () => {
    // 0.05 × 60/min → 3 requests per minute per IP on /v1/events.
    h = await startApp({ RATE_LIMIT_MULTIPLIER: '0.05' });
  });
  afterAll(async () => {
    await h?.close();
  });

  it('limits requests per IP', async () => {
    const anon = id();
    const codes: number[] = [];
    for (let i = 0; i < 5; i++)
      codes.push(
        (
          await h.http
            .post('/v1/events')
            .set('user-agent', UA)
            .set('x-forwarded-for', '203.0.113.77')
            .send(batch(anon, [ev('faq_expand', { faq: `q${i}` })]))
        ).status,
      );
    expect(codes.filter((c) => c === 202)).toHaveLength(3);
    expect(codes.slice(3)).toEqual([429, 429]);
  });
});
