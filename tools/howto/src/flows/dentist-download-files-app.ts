import type { AppFlow } from '../app/driver';
import { appFlow, escape, scrollTo, tapUntil, tpl } from '../lib-app';
import { clinicCases, releasedCase } from '../lib-dentist';

const flow: AppFlow = appFlow({
  article: 'dentist-download-files-app',
  prepare: async () => {
    // A demo case whose files are released (an existing one, so no plan credits are used).
    const done = (await clinicCases()).find((c) => c.status === 'FILES_RELEASED' && !c.reference.startsWith('DEMO-'));
    const c = done ?? (await releasedCase());
    return { id: c.id, ref: c.reference };
  },
  steps: {
    async open(c) {
      await c.sleep(600);
      await c.tap(c.m('cases.list.filterDone'));
      await c.sleep(1200);
      const card = new RegExp(`^${escape(c.vars.ref!)},`);
      await scrollTo(c, card, { at: 450, top: 260 });
      await tapUntil(c, card, c.m('cases.detail.factTurnaround'), { wait: 8000 });
    },
    async card(c) {
      await scrollTo(c, c.m('cases.files.finalFiles'), { at: 250 });
      await c.sleep(500);
    },
    async tap(c) {
      await c.tap(tpl(c, 'cases.files.downloadA11y'));
      await c.sleep(3000);
    },
    async share(c) {
      // The share menu (Files, Mail, printer apps…). Close it without sending.
      await c.sleep(1500);
      await c.tap({ x: 330, y: 135 });
      await c.sleep(800);
    },
  },
});
export default flow;
