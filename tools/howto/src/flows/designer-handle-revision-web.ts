import type { WebFlow } from '../web/driver';
import { designerCase, resetLocale, scrollTo, tickSelfCheck, uploadZip, settle } from '../lib-designer';

const flow: WebFlow = {
  article: 'designer-handle-revision-web',
  account: 'designer',
  start: '/designer',
  async prepare() {
    await resetLocale();
    const c = await designerCase('REVISION_REQUESTED', { pins: true });
    await settle();
    return { id: c.id, ref: c.reference };
  },
  steps: {
    async list(c) {
      const h = c.page.getByRole('heading', { name: c.m('designer.queue.revisionsTitle') });
      await h.waitFor();
      const item = c.page.locator('li').filter({ hasText: c.vars.ref! }).first();
      await item.waitFor();
      await scrollTo(c, item, 300);
      await c.hover(item.getByText(c.vars.ref!));
      await c.click(item.getByRole('link', { name: c.m('designer.common.open') }));
      await c.page.waitForURL(/\/designer\/cases\//);
      await c.page.getByText(c.m('designer.workbench.identityHidden')).waitFor();
      await c.page.waitForLoadState('networkidle').catch(() => undefined);
    },
    async approval(c) {
      await c.hover(c.page.getByRole('heading', { name: c.m('designer.brief.doctorApproval') }));
      await c.page.waitForTimeout(500);
      await c.hover(c.page.getByText(c.m('designer.brief.approval.CHANGES_REQUESTED')).first());
    },
    async requests(c) {
      const h = c.page.getByRole('heading', { name: c.m('designer.brief.changeRequests') });
      await c.hover(h);
      await c.page.waitForTimeout(500);
      await c.hover(c.page.getByText('Please open the contact with 37', { exact: false }).first());
      await c.page.waitForTimeout(700);
      await c.hover(c.page.getByText('Lower this cusp slightly.', { exact: false }).first()).catch(() => undefined);
    },
    async fix(c) {
      await c.hover(c.page.getByRole('heading', { name: c.m('designer.workbench.viewer') }));
    },
    async upload(c) {
      const h = c.page.getByRole('heading', { name: c.m('designer.workbench.uploadDraft'), exact: true });
      await scrollTo(c, h, 120);
      await uploadZip(c);
    },
    async check(c) {
      const h = c.page.getByRole('heading', { name: c.m('designer.workbench.selfCheck'), exact: true });
      await scrollTo(c, h, 140);
      await tickSelfCheck(c);
    },
    async send(c) {
      const send = c.page.getByRole('button', { name: c.m('designer.workbench.sendToQc') });
      await scrollTo(c, send, 420);
      await c.click(send);
      await c.page.getByText(c.m('designer.workbench.sentToQc'), { exact: true }).first().waitFor({ timeout: 15_000 });
    },
  },
};
export default flow;
