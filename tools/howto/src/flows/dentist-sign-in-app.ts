import { screenElements, type AppFlow } from '../app/driver';
import { appFlow, clearField, signOutRaw, tapUntil, tpl } from '../lib-app';

/**
 * Signs out first (off camera), then signs in on camera as the demo dentist with
 * the demo clinic's mobile number. The development build fills in the code.
 */
const DEMO_MOBILE = '9876543210'; // the demo dentist's number (seed-demo.ts), India +91

const flow: AppFlow = appFlow({
  article: 'dentist-sign-in-app',
  prepare: async () => {
    await signOutRaw();
    return {};
  },
  steps: {
    async open(c) {
      await c.waitFor(c.m('auth.login.title'), 15_000);
      await c.sleep(600);
    },
    async country(c) {
      await tapUntil(c, tpl(c, 'auth.login.countryCodeA11y'), c.m('auth.country.title'), { wait: 5000 });
      await c.sleep(1200);
      await c.tap(/India/);
      await c.sleep(800);
    },
    async number(c) {
      // Never send a half-typed number (that would be someone else's account).
      const digits = async () =>
        ((await screenElements()).find((e) => e.label === c.m('auth.login.phoneA11y'))?.value ?? '').replace(/\D/g, '');
      for (let i = 0; ; i++) {
        await c.tap(c.m('auth.login.phoneA11y'));
        await c.sleep(600);
        await clearField(14);
        for (let j = 0; j < DEMO_MOBILE.length; j += 5) {
          await c.type(DEMO_MOBILE.slice(j, j + 5));
          await c.sleep(300);
        }
        await c.sleep(500);
        if ((await digits()) === DEMO_MOBILE) break;
        if (i === 2) throw new Error('Could not type the demo number');
      }
      await c.tap(c.m('auth.login.sendCode'));
      // One code per 30 s per account: if the code screen does not come, ask again.
      if (!(await c.find(c.m('auth.login.verify'), 9000).catch(() => null))) {
        await c.sleep(30_000);
        await c.tap(c.m('auth.login.sendCode'));
      }
      await c.waitFor(c.m('auth.login.verify'), 10_000);
    },
    async code(c) {
      // The development build fills the code in (a real phone gets it by SMS).
      await c.sleep(1200);
    },
    async verify(c) {
      await c.tap(c.m('auth.login.verify'));
      await c.waitFor(c.m('common.tabs.Cases'), 15_000);
      await c.sleep(1500);
    },
  },
});
export default flow;
