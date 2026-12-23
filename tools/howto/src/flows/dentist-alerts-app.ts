import type { AppFlow } from '../app/driver';
import { appFlow, back, escape, tab } from '../lib-app';
import { freshCase } from '../lib-dentist';

const flow: AppFlow = appFlow({
  article: 'dentist-alerts-app',
  prepare: async () => {
    const c = await freshCase('PREVIEW_READY');
    return { id: c.id, ref: c.reference };
  },
  steps: {
    async open(c) {
      await c.sleep(700);
      await tab(c, 'Alerts');
      await c.waitFor(c.m('alerts.markAllRead'));
      await c.sleep(600);
    },
    async tap(c) {
      // The newest alert about our demo case (its design is ready).
      await c.tap(new RegExp(`${escape(c.vars.ref!)}\\b`));
      await c.sleep(2600);
      await back(c);
      await c.sleep(900);
    },
    async 'read-all'(c) {
      await c.tap(c.m('alerts.markAllRead'));
      await c.sleep(1800);
    },
  },
});
export default flow;
