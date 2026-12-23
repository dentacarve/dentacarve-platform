import type { AppFlow } from '../app/driver';
import { appFlow, scrollTo, starts, tab } from '../lib-app';

const flow: AppFlow = appFlow({
  article: 'dentist-notification-settings-app',
  steps: {
    async account(c) {
      await c.sleep(700);
      await tab(c, 'Account');
      await c.sleep(900);
    },
    async prefs(c) {
      await scrollTo(c, starts(c, 'account.main.notificationPrefs'), { at: 450 });
      await c.tap(starts(c, 'account.main.notificationPrefs'));
      await c.waitFor(c.m('account.notifications.push'));
    },
    async toggle(c) {
      // Turn email off, then back on (leaves the demo account as it was).
      await c.sleep(600);
      await c.tap(c.m('account.notifications.email'));
      await c.sleep(1800);
      await c.tap(c.m('account.notifications.email'));
      await c.sleep(1200);
    },
  },
});
export default flow;
