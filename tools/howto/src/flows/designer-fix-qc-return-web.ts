import type { WebFlow } from '../web/driver';
import { designerCase, resetLocale, scrollTo, tickSelfCheck, uploadZip, settle } from '../lib-designer';

const flow: WebFlow = {
  article: 'designer-fix-qc-return-web',
  account: 'designer',
  start: '/designer',
  async prepare() {
    await resetLocale();
    const c = await designerCase('QC_RETURNED');
    await settle();
    return { id: c.id, ref: c.reference };
  },
  steps: {
    async list(c) {
      await c.page.getByRole('heading', { name: c.m('designer.queue.qcReturnedTitle') }).waitFor();
      const item = c.page.locator('li').filter({ hasText: c.vars.ref! }).first();
      await item.waitFor();
      await scrollTo(c, item, 300);
      await c.hover(item.getByText(c.vars.ref!));
      await c.click(item.getByRole('link', { name: c.m('designer.queue.fix') }));
      await c.page.waitForURL(/\/designer\/cases\//);
      await c.page.getByText(c.m('designer.workbench.identityHidden')).waitFor();
      await c.page.waitForLoadState('networkidle').catch(() => undefined);
    },
    async reasons(c) {
      // Draft history lists drafts sent to the doctor only; the QC reasons and
      // note arrive as an internal note (reported as a guide mismatch).
      const h = c.page.getByRole('heading', { name: c.m('designer.workbench.draftHistory'), exact: true }).first();
      await scrollTo(c, h, 160);
      await c.hover(h);
      await c.page.waitForTimeout(800);
      const note = c.page.getByText('Mesial contact with 35 is open', { exact: false }).first();
      await scrollTo(c, note, 260);
      await c.hover(note);
      await c.page.waitForTimeout(1200);
    },
    async fix(c) {
      const h = c.page.getByRole('heading', { name: c.m('designer.workbench.viewer') });
      await scrollTo(c, h, 140);
      await c.hover(h);
    },
    async upload(c) {
      const h = c.page.getByRole('heading', { name: c.m('designer.workbench.uploadDraft'), exact: true });
      await scrollTo(c, h, 120);
      await uploadZip(c);
    },
    async send(c) {
      const h = c.page.getByRole('heading', { name: c.m('designer.workbench.selfCheck'), exact: true });
      await scrollTo(c, h, 140);
      await tickSelfCheck(c);
      const send = c.page.getByRole('button', { name: c.m('designer.workbench.sendToQc') });
      await scrollTo(c, send, 420);
      await c.click(send);
      await c.page.getByText(c.m('designer.workbench.sentToQc'), { exact: true }).first().waitFor({ timeout: 15_000 });
    },
  },
};
export default flow;
