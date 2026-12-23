import { adminFlow, cancel, dialog, nav, pointAt, reason, retype, scrollTo, settle } from '../lib-admin';
import { sleep } from '../media';
import type { WebFlow } from '../web/driver';

/** No over-the-air release is published on the dev stack; the gate edit is only pointed at, then cancelled. */
const flow: WebFlow = adminFlow({
  article: 'admin-app-releases-web',
  account: 'admin',
  start: '/admin',
  steps: {
    async open(c) {
      await nav(c, 'App releases', /\/admin\/releases/);
    },
    async channel(c) {
      await c.click(c.page.getByRole('radio', { name: 'development' }));
      await settle(c, 500);
      await c.click(c.page.getByRole('radio', { name: 'production' }));
      await settle(c, 300);
      await c.click(c.page.getByRole('radio', { name: 'iOS' }));
      await settle(c, 300);
    },
    async rollout(c) {
      await c.hover(c.page.getByRole('heading', { name: /^Over-the-air updates/ }));
      await sleep(500);
      await c.hover(c.page.getByText(/^No releases in this slot yet/).first());
    },
    async problems(c) {
      await c.hover(c.page.getByText(/Step a release up the rollout ladder/).first());
    },
    async gate(c) {
      await scrollTo(c, c.page.getByRole('heading', { name: /^Native version gate/ }), 120);
      await retype(c, c.page.getByRole('spinbutton', { name: 'Latest build' }).first(), '12');
      await c.type(c.page.getByRole('textbox', { name: 'Version name' }).first(), '1.2.0');
      await retype(c, c.page.getByRole('spinbutton', { name: 'Minimum supported build' }).first(), '10');
    },
    async save(c) {
      await c.click(c.page.getByRole('button', { name: 'Save gate' }).first());
      await dialog(c).waitFor();
      await reason(c, 'Build 12 is live in the App Store');
      await pointAt(c, dialog(c).getByRole('button', { name: 'Save gate' }));
      await sleep(1000);
      await cancel(c);
      await c.page.reload();
    },
  },
});
export default flow;
