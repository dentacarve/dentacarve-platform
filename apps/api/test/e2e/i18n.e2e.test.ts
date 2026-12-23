/**
 * Languages (e2e): a user who chose Arabic gets Arabic catalogue names and an
 * Arabic notification; guests get the Accept-Language catalogue; errors come
 * back in the caller's language with a stable messageKey.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TEMPLATE_TRANSLATIONS } from '../../src/modules/notifications/templates.i18n';
import { type Harness, startApp, TEST_DB } from './harness';
import { clinic, readyCase, staff } from './helpers';

const suite = TEST_DB ? describe : describe.skip;

suite('i18n (e2e)', () => {
  let h: Harness;

  beforeAll(async () => {
    h = await startApp();
  });
  afterAll(async () => {
    await h?.close();
  });

  it('Arabic user: case type names, Rx labels, case status and a CASE_SUBMITTED notification in Arabic', async () => {
    const { owner, orgId } = await clinic(h, 'Arabic Clinic');
    await h.http.patch('/v1/me').set(owner.auth).send({ locale: 'ar-AE' }).expect(200);
    const me = await h.http.get('/v1/me').set(owner.auth).expect(200);
    expect(me.body.locale).toBe('ar');

    const types = await h.http.get('/v1/case-types').set(owner.auth).expect(200);
    const crown = types.body.find((c: { code: string }) => c.code === 'CROWN');
    expect(crown.name).toBe('تاج');
    expect(
      crown.rxForm.fields.some((f: { label: string }) => /[\u0600-\u06FF]/.test(f.label)),
    ).toBe(true);

    const ops = await staff(h, 'OPERATIONS');
    const c = await readyCase(h, owner, orgId, ops);
    const list = await h.http.get('/v1/notifications').set(owner.auth).expect(200);
    const submitted = list.body.items.find(
      (n: { eventCode: string; caseId: string }) =>
        n.eventCode === 'CASE_SUBMITTED' && n.caseId === c.id,
    );
    expect(submitted).toBeDefined();
    const reference = (await h.prisma.case.findUniqueOrThrow({ where: { id: c.id } })).reference;
    expect(submitted.title).toBe(
      TEMPLATE_TRANSLATIONS.ar.CASE_SUBMITTED!.title.replace('{caseRef}', reference),
    );
    // {caseType} is the Arabic case type name, not "Crown".
    expect(submitted.body).toContain('تاج');

    const detail = await h.http.get(`/v1/cases/${c.id}`).set(owner.auth).expect(200);
    expect(detail.body.caseTypeName).toBe('تاج');
    expect(detail.body.statusLabel).toMatch(/[\u0600-\u06FF]/);
  });

  it('guests get the catalogue in their Accept-Language; admin endpoints stay English', async () => {
    const fr = await h.http
      .get('/v1/public/catalog')
      .set('accept-language', 'fr-FR,fr;q=0.9,en;q=0.8')
      .expect(200);
    expect(fr.body.caseTypes.find((c: { code: string }) => c.code === 'CROWN').name).toBe(
      'Couronne',
    );
    const en = await h.http.get('/v1/public/catalog').expect(200);
    expect(en.body.caseTypes.find((c: { code: string }) => c.code === 'CROWN').name).toBe('Crown');

    const admin = await staff(h, 'ADMIN');
    const rows = await h.http
      .get('/v1/admin/case-types')
      .set(admin.auth)
      .set('accept-language', 'ru')
      .expect(200);
    const crown = rows.body.find((c: { code: string }) => c.code === 'CROWN');
    expect(crown.name).toBe('Crown');
    expect(crown.translations.ru.name).toBeTruthy();
  });

  it('errors come back in the caller language with a stable messageKey', async () => {
    const { owner } = await clinic(h, 'Russian Clinic');
    await h.http.patch('/v1/me').set(owner.auth).send({ locale: 'ru' }).expect(200);
    const r = await h.http.get('/v1/cases/does-not-exist').set(owner.auth);
    expect(r.status).toBe(404);
    expect(r.body.error.code).toBe('NOT_FOUND');
    expect(r.body.error.message).toMatch(/[\u0400-\u04FF]/);
  });

  it('admin template list has every language', async () => {
    const admin = await staff(h, 'ADMIN');
    const r = await h.http.get('/v1/admin/notification-templates').set(admin.auth).expect(200);
    const locales = new Set(r.body.map((t: { locale: string }) => t.locale));
    expect([...locales].sort()).toEqual(['ar', 'en', 'fr', 'ru']);
    const ar = r.body.find(
      (t: { eventCode: string; channel: string; locale: string }) =>
        t.eventCode === 'PREVIEW_READY' && t.channel === 'EMAIL' && t.locale === 'ar',
    );
    expect(ar.defaultSubject).toBe(TEMPLATE_TRANSLATIONS.ar.PREVIEW_READY!.title);
  });
});
