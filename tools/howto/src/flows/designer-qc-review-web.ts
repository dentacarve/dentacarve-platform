import type { WebFlow } from '../web/driver';
import { designerCase, qcClaim, resetLocale, scrollTo, settle } from '../lib-designer';

const NOTE: Record<string, string> = {
  en: 'Tooth 36: the mesial contact with 35 is open. Close it to a light contact.',
  fr: 'Dent 36 : le contact mésial avec 35 est ouvert. Refermez-le en contact léger.',
  ar: 'السن 36: التماس الإنسي مع 35 مفتوح. أغلقه بتماس خفيف.',
  ru: 'Зуб 36: мезиальный контакт с 35 открыт. Сделайте лёгкий контакт.',
};

/** Two drafts: the first one passes, the second one fails with reasons. */
const flow: WebFlow = {
  article: 'designer-qc-review-web',
  account: 'qc',
  start: '/designer/qc/{id}',
  async prepare() {
    await resetLocale('qc');
    const a = await designerCase('IN_QC');
    const b = await designerCase('IN_QC');
    await qcClaim(a.id);
    await qcClaim(b.id);
    await settle('qc');
    return { id: a.id, ref2: b.reference };
  },
  steps: {
    async rx(c) {
      const h = c.page.getByRole('heading', { name: c.m('designer.qc.rx'), exact: true });
      await h.waitFor();
      await scrollTo(c, h, 200);
      await c.hover(h);
    },
    async history(c) {
      const h = c.page.getByRole('heading', { name: c.m('designer.qc.previousReviews') });
      await scrollTo(c, h, 200);
      await c.hover(h);
    },
    async checklist(c) {
      const h = c.page.getByRole('heading', { name: c.m('designer.qc.checklist'), exact: true });
      await scrollTo(c, h, 140);
      const boxes = c.page.getByRole('checkbox');
      const n = await boxes.count();
      for (let i = 0; i < n; i++) await c.click(boxes.nth(i));
    },
    async pass(c) {
      await c.click(c.page.getByRole('button', { name: c.m('designer.qc.pass'), exact: true }));
      await c.page.getByText(c.m('designer.qc.passed')).first().waitFor({ timeout: 15_000 });
      await c.page.waitForURL(/\/designer\/qc$/, { timeout: 15_000 }).catch(() => undefined);
    },
    async reasons(c) {
      const row = c.page.getByRole('row').filter({ hasText: c.vars.ref2! });
      await row.waitFor();
      await c.click(row.getByRole('link', { name: c.m('designer.qc.review') }));
      await c.page.getByRole('heading', { name: c.m('designer.qc.decision') }).waitFor();
      await c.page.waitForLoadState('networkidle').catch(() => undefined);
      await c.click(c.page.getByRole('button', { name: c.m('designer.qc.reasons.CONTACTS'), exact: true }));
      await c.page.waitForTimeout(300);
      await c.click(c.page.getByRole('button', { name: c.m('designer.qc.reasons.OCCLUSION'), exact: true }));
    },
    async note(c) {
      await c.type(c.page.getByLabel(c.m('designer.qc.noteForDesigner')), NOTE[c.locale] ?? NOTE.en!);
      await c.click(c.page.getByRole('button', { name: c.m('designer.qc.fail'), exact: true }));
      await c.page.getByText(c.m('designer.qc.returned')).first().waitFor({ timeout: 15_000 });
    },
  },
};
export default flow;
