import { adminFlow, cancel, dialog, nav, pointAt, reason, settle } from '../lib-admin';
import { sleep } from '../media';
import type { WebFlow } from '../web/driver';

/** Text is edited in the form; "Save template" is only pointed at, then cancelled. */
const flow: WebFlow = adminFlow({
  article: 'admin-templates-web',
  account: 'admin',
  start: '/admin',
  steps: {
    async open(c) {
      await nav(c, 'Notification templates', /\/admin\/templates/);
    },
    async language(c) {
      await c.click(c.page.getByRole('radio', { name: 'Français' }));
      await settle(c, 500);
      await c.click(c.page.getByRole('radio', { name: 'English' }));
      await settle(c, 300);
    },
    async event(c) {
      await c.click(c.page.getByRole('button', { name: 'PREVIEW_READY email' }));
      await settle(c, 400);
    },
    async switch(c) {
      const s = c.page.getByRole('switch', { name: 'Send this notification' });
      await c.click(s);
      await sleep(600);
      await c.click(s);
    },
    async text(c) {
      const sub = c.page.getByLabel('Subject');
      await c.hover(sub);
      await sub.click();
      await sub.press('End');
      await sub.pressSequentially(' – please review', { delay: 55 });
      await c.hover(c.page.getByLabel('Body', { exact: true }));
    },
    async preview(c) {
      await c.hover(c.page.getByText('Preview', { exact: true }).first());
    },
    async save(c) {
      await c.click(c.page.getByRole('button', { name: 'Save', exact: true }));
      await dialog(c).waitFor();
      await reason(c, 'Clearer subject for design previews');
      await pointAt(c, dialog(c).getByRole('button', { name: 'Save template' }));
      await sleep(1000);
      await cancel(c);
      await c.page.reload();
    },
  },
});
export default flow;
