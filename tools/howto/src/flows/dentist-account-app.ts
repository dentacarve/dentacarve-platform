import type { AppFlow } from '../app/driver';
import { appFlow, ci, scrollTo, starts, tab } from '../lib-app';

const flow: AppFlow = appFlow({
  article: 'dentist-account-app',
  steps: {
    async open(c) {
      await c.sleep(700);
      await tab(c, 'Account');
      await c.waitFor(ci(c, 'account.main.organisation'));
    },
    async org(c) {
      await c.sleep(600);
    },
    async signin(c) {
      await scrollTo(c, ci(c, 'account.main.signInMethods'), { at: 200, bottom: 420 });
    },
    async help(c) {
      await scrollTo(c, starts(c, 'account.main.help'), { at: 420 });
      await c.sleep(500);
      // Opens an email to support (no mail app on the simulator, so nothing opens).
      await c.tap(starts(c, 'account.main.help'));
      await c.sleep(1500);
    },
    async signout(c) {
      await scrollTo(c, c.m('common.actions.signOut'), { at: 600 });
      await c.tap(c.m('common.actions.signOut'));
      await c.waitFor(c.m('account.main.signOutTitle'), 6000);
      await c.sleep(1800);
      // Stay signed in: cancel.
      await c.tap(c.m('common.actions.cancel'));
      await c.sleep(600);
    },
  },
});
export default flow;
