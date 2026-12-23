import type { AppFlow } from '../app/driver';
import { appFlow, drag, signOutRaw, tab, tapUntil } from '../lib-app';

/**
 * Signs out first (off camera). Ends on the sign-in screen; sign the demo dentist
 * back in afterwards (tools/howto: signInDemoRaw in lib-app.ts).
 */
const flow: AppFlow = appFlow({
  article: 'dentist-skip-login-app',
  prepare: async () => {
    await signOutRaw();
    return {};
  },
  steps: {
    async skip(c) {
      await c.waitFor(c.m('auth.login.skip'), 15_000);
      await c.sleep(800);
      await tapUntil(c, c.m('auth.login.skip'), c.m('common.tabs.Home'), { wait: 6000 });
      await c.sleep(800);
    },
    async home(c) {
      for (let i = 0; i < 4; i++) {
        await drag(214, 700, 214, 260, 0.8);
        await c.sleep(1100);
      }
    },
    async tabs(c) {
      await tab(c, 'Cases');
      await c.waitFor(c.m('home.gate.casesTitle'), 6000);
      await c.sleep(800);
    },
    async 'sign-in'(c) {
      await c.tap(c.m('home.gate.signIn'));
      await c.waitFor(c.m('auth.login.title'), 8000);
      await c.sleep(1200);
    },
  },
});
export default flow;
