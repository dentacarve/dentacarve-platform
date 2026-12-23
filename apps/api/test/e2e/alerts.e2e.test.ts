/**
 * Phase 3 alerts (e2e): configurable rules, evaluation from the hourly cron,
 * per-subject dedupe + cooldown, in-app notification to monitoring staff,
 * admin-only management.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Harness, login, type Session, startApp, TEST_DB, uniquePhone } from './harness';
import { staff } from './helpers';

const suite = TEST_DB ? describe : describe.skip;
const CRON = { Authorization: 'Bearer e2e-cron-secret-0123456789abcdef' };

suite('alerts (e2e)', () => {
  let h: Harness;
  let admin: Session;
  let saved: { code: string; threshold: number; cooldownMinutes: number; enabled: boolean }[];

  beforeAll(async () => {
    h = await startApp();
    admin = await staff(h, 'ADMIN');
    saved = await h.prisma.alertRule.findMany({
      select: { code: true, threshold: true, cooldownMinutes: true, enabled: true },
    });
  });
  afterAll(async () => {
    for (const r of saved ?? [])
      await h.prisma.alertRule.update({
        where: { code: r.code },
        data: { threshold: r.threshold, cooldownMinutes: r.cooldownMinutes, enabled: r.enabled },
      });
    await h?.close();
  });

  it('lists seeded rules; customers cannot touch them', async () => {
    const r = await h.http.get('/v1/admin/alert-rules').set(admin.auth).expect(200);
    const codes = r.body.map((x: { code: string }) => x.code);
    for (const c of [
      'error-spike',
      'sla-breaches',
      'failed-jobs',
      'payment-webhook-failures',
      'worker-unreachable',
      'db-latency',
    ])
      expect(codes).toContain(c);
    const customer = await login(h, uniquePhone());
    expect(
      (
        await h.http
          .put('/v1/admin/alert-rules/error-spike')
          .set(customer.auth)
          .send({ threshold: 0 })
      ).status,
    ).toBe(403);
  });

  it('fires an error-spike alert per fingerprint once per cooldown and notifies staff in-app', async () => {
    await h.http
      .put('/v1/admin/alert-rules/error-spike')
      .set(admin.auth)
      .send({ threshold: 5, cooldownMinutes: 60, enabled: true, reason: 'e2e' })
      .expect(200);
    const fp = `e2e-fp-${Date.now()}`;
    await h.prisma.errorEvent.createMany({
      data: Array.from({ length: 6 }, () => ({
        source: 'API',
        message: 'Boom in e2e',
        fingerprint: fp,
        route: '/v1/e2e',
      })),
    });
    const quiet = `e2e-fp-quiet-${Date.now()}`;
    await h.prisma.errorEvent.createMany({
      data: Array.from({ length: 2 }, () => ({
        source: 'API',
        message: 'rare',
        fingerprint: quiet,
      })),
    });
    const cron = await h.http.get('/v1/internal/cron/hourly').set(CRON).expect(200);
    const task = cron.body.tasks.find((t: { name: string }) => t.name === 'alerts.evaluate');
    expect(task.status).toBe('SUCCEEDED');
    const fired = task.result.fired.map((f: { dedupeKey: string }) => f.dedupeKey);
    expect(fired).toContain(`error-spike:${fp}`);
    expect(fired).not.toContain(`error-spike:${quiet}`);

    // Same condition an hour later is inside the cooldown: suppressed.
    const again = await h.http.post('/v1/admin/alert-rules/evaluate').set(admin.auth).expect(200);
    expect(again.body.fired.map((f: { dedupeKey: string }) => f.dedupeKey)).not.toContain(
      `error-spike:${fp}`,
    );
    expect(again.body.suppressed).toBeGreaterThanOrEqual(1);

    // Other rules may fire in the same run, so look for this one, not just the newest.
    const inbox = await h.prisma.notification.findMany({
      where: { userId: admin.userId, eventCode: 'ADMIN_ALERT' },
      select: { title: true },
    });
    expect(inbox.map((n) => n.title)).toContainEqual(expect.stringContaining('Error spike'));
    const events = await h.http.get('/v1/admin/alerts').set(admin.auth).expect(200);
    expect(
      events.body.some((e: { dedupeKey: string }) => e.dedupeKey === `error-spike:${fp}`),
    ).toBe(true);
  });

  it('alerts on payment webhook failures', async () => {
    await h.http
      .put('/v1/admin/alert-rules/payment-webhook-failures')
      .set(admin.auth)
      .send({ threshold: 1, cooldownMinutes: 0 })
      .expect(200);
    await h.prisma.webhookEvent.create({
      data: {
        provider: 'RAZORPAY',
        eventId: `e2e-${Date.now()}`,
        type: 'payment.captured',
        status: 'FAILED',
        error: 'e2e',
      },
    });
    const r = await h.http.post('/v1/admin/alert-rules/evaluate').set(admin.auth).expect(200);
    expect(r.body.fired.map((f: { code: string }) => f.code)).toContain('payment-webhook-failures');
    const rule = (await h.http.get('/v1/admin/alert-rules').set(admin.auth).expect(200)).body.find(
      (x: { code: string }) => x.code === 'payment-webhook-failures',
    );
    expect(rule.lastValue).toBeGreaterThanOrEqual(1);
    expect(rule.lastFiredAt).not.toBeNull();
  });
});
