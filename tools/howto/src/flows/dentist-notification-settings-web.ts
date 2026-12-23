import { glide, lead, pause, settle, sideNav } from '../lib-dentist';
import type { WebFlow } from '../web/driver';

/** Account → Notifications: turn a channel off and on again (left as it was). */
const flow: WebFlow = {
  article: 'dentist-notification-settings-web',
  account: 'dentist',
  start: '/app',
  steps: lead({
    async account(c) {
      await c.click(sideNav(c, '/app/account'));
      await settle(c, /\/app\/account/);
    },
    async section(c) {
      const h = c.page.getByRole('heading', { name: c.m('account.account.notifications') });
      await glide(c, h, 0.2);
      await c.hover(h);
    },
    async toggle(c) {
      const push = c.page.getByRole('switch', { name: c.m('account.account.push') });
      const email = c.page.getByRole('switch', { name: c.m('account.common.email'), exact: true });
      const whatsapp = c.page.getByRole('switch', { name: c.m('account.account.whatsapp') });
      await c.click(email);
      await pause(900);
      await c.click(email);
      await pause(700);
      await c.click(push);
      await pause(900);
      await c.click(push);
      await pause(500);
      await c.hover(whatsapp);
    },
  }),
};
export default flow;
