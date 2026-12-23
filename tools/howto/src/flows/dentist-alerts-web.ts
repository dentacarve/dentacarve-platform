import { freshCase, inRecordingLocale, lead, pause, settle, sideNav } from '../lib-dentist';
import type { WebFlow } from '../web/driver';

/** Alerts page: All / Unread, open an alert, mark all read. */
const flow: WebFlow = {
  article: 'dentist-alerts-web',
  account: 'dentist',
  start: '/app',
  // A new case in design brings fresh "received" and "design started" alerts.
  prepare: async () => {
    const c = await inRecordingLocale(() => freshCase('IN_DESIGN'));
    return { id: c.id, ref: c.reference };
  },
  steps: lead({
    async open(c) {
      await c.click(sideNav(c, '/app/alerts'));
      await settle(c, /\/app\/alerts/);
    },
    async filter(c) {
      await c.click(c.page.getByRole('tab', { name: new RegExp(`^${c.m('account.alerts.unread')}`) }));
      await pause(1000);
      await c.click(c.page.getByRole('tab', { name: c.m('account.alerts.all'), exact: true }));
    },
    async 'open-alert'(c) {
      const alert = c.page.getByRole('button').filter({ hasText: c.vars.ref! }).first();
      await c.click(alert);
      await settle(c, new RegExp(`/app/cases/${c.vars.id}`));
    },
    async 'read-all'(c) {
      await c.click(sideNav(c, '/app/alerts'));
      await settle(c, /\/app\/alerts/);
      await c.click(c.page.getByRole('button', { name: c.m('account.alerts.markAllRead') }));
      await pause(800);
    },
  }),
};
export default flow;
