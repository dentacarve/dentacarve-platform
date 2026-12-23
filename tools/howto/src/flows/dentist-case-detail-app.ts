import type { AppFlow } from '../app/driver';
import { appFlow, escape, scrollTo, tapUntil } from '../lib-app';
import { freshCase } from '../lib-dentist';

const flow: AppFlow = appFlow({
  article: 'dentist-case-detail-app',
  prepare: async () => {
    const c = await freshCase('PREVIEW_READY');
    return { id: c.id, ref: c.reference };
  },
  steps: {
    async open(c) {
      await c.sleep(1800);
      await c.tap(new RegExp(`^${escape(c.vars.ref!)},`));
      await c.waitFor(c.m('cases.detail.viewDesign'));
    },
    async banner(c) {
      await c.sleep(400);
    },
    async facts(c) {
      await scrollTo(c, c.m('cases.detail.factPatientRef'), { at: 600, bottom: 700 });
    },
    async status(c) {
      await scrollTo(c, c.m('cases.detail.status'), { at: 190, bottom: 330 });
    },
    async drafts(c) {
      await scrollTo(c, c.m('cases.drafts.view3d'), { at: 420 });
      await tapUntil(c, c.m('cases.drafts.view3d'), c.m('cases.html.share'), { wait: 8000 });
      await c.sleep(1500);
      await c.sleep(2500);
      await c.tap(c.m('common.actions.close'));
      await c.sleep(800);
    },
    async chat(c) {
      await scrollTo(c, c.m('cases.detail.chat'), { at: 300 });
      await c.tap(c.m('cases.detail.chat'));
      await c.sleep(2500);
    },
  },
});
export default flow;
