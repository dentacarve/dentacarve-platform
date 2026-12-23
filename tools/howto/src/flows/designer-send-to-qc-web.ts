import type { WebFlow } from '../web/driver';
import { designerCase, resetLocale, scrollTo, tickSelfCheck, uploadZip, settle } from '../lib-designer';

const flow: WebFlow = {
  article: 'designer-send-to-qc-web',
  account: 'designer',
  start: '/designer/cases/{id}',
  async prepare() {
    await resetLocale();
    const c = await designerCase('IN_DESIGN');
    await settle();
    return { id: c.id };
  },
  steps: {
    async read(c) {
      const send = c.page.getByRole('button', { name: c.m('designer.workbench.sendToQc') });
      await send.waitFor();
      await scrollTo(c, send, 420);
      await c.hover(send);
      await c.page.waitForTimeout(400);
      await c.hover(c.page.getByText(c.m('designer.workbench.toUnlock', { blockers: '' }).replace(/\.$/, '').trim(), { exact: false }));
    },
    async ready(c) {
      await uploadZip(c);
      await tickSelfCheck(c);
      const send = c.page.getByRole('button', { name: c.m('designer.workbench.sendToQc') });
      await scrollTo(c, send, 420);
      await c.hover(c.page.getByText(c.m('designer.workbench.ready')));
      await c.page.waitForTimeout(500);
      await c.click(send);
    },
    async sent(c) {
      await c.page.getByText(c.m('designer.workbench.sentToQc'), { exact: true }).first().waitFor({ timeout: 15_000 });
      await c.page.waitForTimeout(800);
      await c.hover(c.page.getByText(c.m('designer.workbench.sentToQc'), { exact: true }).first());
    },
  },
};
export default flow;
