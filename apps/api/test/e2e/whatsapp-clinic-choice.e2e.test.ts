/**
 * WhatsApp "which clinic?" (e2e, real DB, log-only WhatsApp client):
 *  - a dentist in three clinics sends a scan with no clinic pinned -> numbered
 *    list, the file is held (no case yet), a second file is held quietly;
 *  - "2" -> one DRAFT in clinic 2 with both files and the caption's teeth;
 *    the pick is remembered, so the next file goes there without asking;
 *  - "clinic 3 crown 36" in one go goes to clinic 3 and becomes the default;
 *  - a bad answer re-asks once, a second bad answer drops the held files;
 *  - an answer after the time limit gets the expiry message;
 *  - the state lives in User.notificationPrefs.whatsappIntake and survives a
 *    notification-preferences update;
 *  - admin route preview explains the routing decision.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LogWhatsAppClient, WHATSAPP_CLIENT } from '../../src/infra/whatsapp/whatsapp-client';
import { SettingsService } from '../../src/modules/config-centre/settings.service';
import {
  type WaInboundMessage,
  WhatsAppIntakeService,
} from '../../src/modules/whatsapp/whatsapp-intake.service';
import { type Harness, login, type Session, startApp, TEST_DB, uniquePhone } from './harness';
import { FIX, staff } from './helpers';

const suite = TEST_DB ? describe : describe.skip;
const RUN = Date.now().toString(36);

suite('WhatsApp clinic choice (e2e)', () => {
  let h: Harness;
  let wa: LogWhatsAppClient;
  let intake: WhatsAppIntakeService;
  let dentist: Session;
  let phone: string;
  let userId: string;
  const orgs: { id: string; name: string }[] = [];
  let n = 0;

  const stl = () => readFileSync(path.join(FIX, 'sample-prep-scan.stl'));
  const doc = (caption?: string): WaInboundMessage => {
    const id = `media_cc_${RUN}_${++n}`;
    wa.stashMedia(id, { bytes: stl(), mimeType: 'model/stl' });
    return {
      id: `wamid.cc.${RUN}.${n}`,
      from: phone.replace('+', ''),
      type: 'document',
      document: { id, filename: `scan${n}.stl`, mime_type: 'model/stl', caption },
    };
  };
  const txt = (body: string): WaInboundMessage => ({
    id: `wamid.cc.${RUN}.${++n}`,
    from: phone.replace('+', ''),
    type: 'text',
    text: { body },
  });
  const send = (m: WaInboundMessage) => intake.handleInline(m);
  const waCases = (orgId: string) =>
    h.prisma.case.findMany({
      where: { organizationId: orgId, intakeChannel: 'WHATSAPP', createdById: userId },
      include: { files: true, teeth: true, caseType: true },
      orderBy: { createdAt: 'asc' },
    });
  const state = async () =>
    (
      (await h.prisma.user.findUniqueOrThrow({ where: { id: userId } })).notificationPrefs as {
        whatsappIntake?: {
          pending?: { messages: unknown[]; expiresAt: string };
          defaultOrgId?: string;
        };
      } | null
    )?.whatsappIntake ?? {};
  const clearState = () =>
    h.prisma.user.update({ where: { id: userId }, data: { notificationPrefs: {} } });

  beforeAll(async () => {
    h = await startApp({ PUBLIC_WEB_URL: 'https://web.e2e.test', PAYMENT_PROVIDER: '' });
    wa = h.app.get<LogWhatsAppClient>(WHATSAPP_CLIENT);
    intake = h.app.get(WhatsAppIntakeService);
    phone = uniquePhone();
    dentist = await login(h, phone);
    // Created out of name order: the list is sorted by name.
    for (const name of [`Gamma ${RUN}`, `Alpha ${RUN}`, `Beta ${RUN}`]) {
      const r = await h.http
        .post('/v1/orgs')
        .set(dentist.auth)
        .send({ typeCode: 'CLINIC', displayName: name, countryCode: 'IN', billingCurrency: 'INR' })
        .expect(201);
      orgs.push({ id: r.body.id, name });
    }
    orgs.sort((a, b) => a.name.localeCompare(b.name));
    const ident = await h.prisma.userIdentifier.findFirstOrThrow({ where: { value: phone } });
    userId = ident.userId;
  });
  afterAll(async () => {
    if (h) {
      await h.prisma.setting.deleteMany({ where: { key: 'whatsapp.intake', scopeType: 'GLOBAL' } });
      await h.close();
    }
  });

  it('asks which clinic, holds the files, then files them in the picked clinic', async () => {
    const first = await send(doc('crown 36'));
    expect(first.outcome).toBe('clinic_choice_asked');
    expect(first.caseId).toBeNull();
    expect(first.replies[0]).toBe(
      `Which clinic is this for? Reply 1, 2 or 3:\n1. ${orgs[0]!.name}\n2. ${orgs[1]!.name}\n3. ${orgs[2]!.name}\nWe'll hold what you sent for 30 min. Next time you can start with e.g. "clinic 2 crown 36".`,
    );
    const second = await send(doc());
    expect(second).toMatchObject({ outcome: 'clinic_choice_held', replies: [] });
    expect((await state()).pending?.messages).toHaveLength(2);
    for (const o of orgs) expect(await waCases(o.id)).toHaveLength(0);
    const ev = await h.prisma.webhookEvent.findFirstOrThrow({
      where: { provider: 'WHATSAPP', eventId: `wamid.cc.${RUN}.1` },
    });
    expect(ev.status).toBe('PROCESSED');

    const pick = await send(txt('2'));
    expect(pick.outcome).toBe('draft_created');
    const [c] = await waCases(orgs[1]!.id);
    expect(c).toBeDefined();
    expect(pick.caseId).toBe(c!.id);
    expect(c!.status).toBe('DRAFT');
    expect(c!.caseType.code).toBe('CROWN');
    expect(c!.teeth.map((t) => t.fdi)).toEqual([36]);
    expect(c!.files).toHaveLength(2);
    expect(pick.replies[0]).toContain(`for ${orgs[1]!.name}`);
    expect(pick.replies[0]).toContain(`https://web.e2e.test/app/cases/${c!.id}`);
    expect(pick.replies[0]).toContain('stays your WhatsApp clinic for 24 h');
    expect(await waCases(orgs[0]!.id)).toHaveLength(0);
    const st = await state();
    expect(st.pending).toBeUndefined();
    expect(st.defaultOrgId).toBe(orgs[1]!.id);

    // Remembered: the next file goes to clinic 2 without asking (joins the draft).
    const next = await send(doc());
    expect(next.outcome).toBe('draft_updated');
    expect(next.caseId).toBe(c!.id);
    expect((await waCases(orgs[1]!.id))[0]!.files).toHaveLength(3);
  });

  it('the state survives a notification-preferences update', async () => {
    await h.http
      .put('/v1/me/notification-preferences')
      .set(dentist.auth)
      .send({ push: false })
      .expect(200);
    expect((await state()).defaultOrgId).toBe(orgs[1]!.id);
  });

  it('"clinic 3 crown 36" in one go goes to clinic 3 and becomes the default', async () => {
    const r = await send(doc('clinic 3 crown 36'));
    expect(r.outcome).toBe('draft_created');
    const [c] = await waCases(orgs[2]!.id);
    expect(r.caseId).toBe(c!.id);
    expect(c!.teeth.map((t) => t.fdi)).toEqual([36]);
    expect(c!.files).toHaveLength(1);
    expect((await state()).defaultOrgId).toBe(orgs[2]!.id);
    // the note keeps the dentist's words without the clinic prefix
    const notes = await h.prisma.comment.findMany({ where: { caseId: c!.id } });
    expect(notes.map((x) => x.body)).toContain('Sent on WhatsApp: crown 36');
  });

  it('a bad answer re-asks once, then the held files are dropped', async () => {
    await clearState();
    expect((await send(doc('veneer 11'))).outcome).toBe('clinic_choice_asked');
    const again = await send(txt('the big one'));
    expect(again.outcome).toBe('clinic_choice_invalid');
    expect(again.replies[0]).toMatch(
      /^Sorry, we didn't catch that\. Which clinic is this for\? Reply 1, 2 or 3:/,
    );
    const before = await Promise.all(orgs.map((o) => waCases(o.id)));
    const gaveUp = await send(txt('9'));
    expect(gaveUp.outcome).toBe('clinic_choice_expired');
    expect(gaveUp.replies[0]).toMatch(/couldn't tell which clinic/);
    expect(await state()).toEqual({});
    const after = await Promise.all(orgs.map((o) => waCases(o.id)));
    expect(after.map((x) => x.length)).toEqual(before.map((x) => x.length));
  });

  it('an answer after the time limit gets the expiry message; the limit is configurable', async () => {
    await h.prisma.setting.upsert({
      where: {
        key_scopeType_scopeId: { key: 'whatsapp.intake', scopeType: 'GLOBAL', scopeId: '*' },
      },
      create: {
        key: 'whatsapp.intake',
        scopeType: 'GLOBAL',
        scopeId: '*',
        value: {
          enabled: true,
          defaultCaseTypeCode: 'CROWN',
          defaultTierCode: 'STANDARD',
          mergeWindowMinutes: 30,
          maxMessagesPerHour: 100,
          unknownReplyEveryHours: 24,
          clinicChoiceMinutes: 5,
          rememberClinicHours: 0,
        },
      },
      update: {
        value: {
          enabled: true,
          defaultCaseTypeCode: 'CROWN',
          defaultTierCode: 'STANDARD',
          mergeWindowMinutes: 30,
          maxMessagesPerHour: 100,
          unknownReplyEveryHours: 24,
          clinicChoiceMinutes: 5,
          rememberClinicHours: 0,
        },
      },
    });
    h.app.get(SettingsService).invalidate();
    await clearState();
    const asked = await send(doc());
    expect(asked.replies[0]).toContain('hold what you sent for 5 min');
    const st = await state();
    expect(Date.parse(st.pending!.expiresAt) - Date.now()).toBeLessThanOrEqual(5 * 60_000);
    // Age the question past its limit.
    const prefs = {
      whatsappIntake: {
        ...st,
        pending: { ...st.pending!, expiresAt: new Date(Date.now() - 1000).toISOString() },
      },
    };
    await h.prisma.user.update({
      where: { id: userId },
      data: { notificationPrefs: prefs as object },
    });
    const late = await send(txt('1'));
    expect(late.outcome).toBe('clinic_choice_expired');
    expect(late.replies[0]).toMatch(/wasn't added: we hold files for 5 min/);
    expect(await state()).toEqual({});
    // rememberClinicHours 0: a pick is not remembered.
    const r = await send(doc('clinic 1 crown 36'));
    expect(r.outcome).toBe('draft_created');
    expect((await state()).defaultOrgId).toBeUndefined();
    expect(r.replies[0]).not.toContain('stays your WhatsApp clinic');
  });

  it('admin route preview explains each currency (draft rules too)', async () => {
    const admin = await staff(h, 'ADMIN');
    const r = await h.http
      .post('/v1/admin/payments/route-preview')
      .set(admin.auth)
      .send({ currencies: ['INR', 'USD'], country: 'IN' })
      .expect(200);
    expect(r.body.items[0]).toMatchObject({
      currency: 'INR',
      routedProvider: 'RAZORPAY',
      matchedRule: 0,
    });
    expect(r.body.items[0].reason).toMatch(/^Rule 1 \(INR\) → Razorpay/);
    const draft = await h.http
      .post('/v1/admin/payments/route-preview')
      .set(admin.auth)
      .send({
        currencies: ['INR'],
        country: 'IN',
        routing: {
          rules: [{ country: 'IN', provider: 'STRIPE' }],
          defaultProvider: 'RAZORPAY',
          fallbackToBankTransfer: true,
        },
      })
      .expect(200);
    expect(draft.body.items[0]).toMatchObject({ routedProvider: 'STRIPE', matchedRule: 0 });
    await h.http
      .post('/v1/admin/payments/route-preview')
      .set(admin.auth)
      .send({ currencies: ['INR'], routing: { rules: [], defaultProvider: 'PAYPAL' } })
      .expect(400);
    await h.http
      .post('/v1/admin/payments/route-preview')
      .set(dentist.auth)
      .send({ currencies: ['INR'] })
      .expect(403);
  });
});
