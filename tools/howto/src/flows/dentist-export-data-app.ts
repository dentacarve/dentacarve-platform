import type { AppFlow } from '../app/driver';
import { appFlow, ci, scrollTo, starts, tab } from '../lib-app';

const flow: AppFlow = appFlow({
  article: 'dentist-export-data-app',
  steps: {
    async open(c) {
      await c.sleep(600);
      await tab(c, 'Account');
      await c.sleep(900);
      await scrollTo(c, ci(c, 'account.main.privacyData'), { at: 200, bottom: 400 });
    },
    async download(c) {
      await c.tap(starts(c, 'account.main.downloadData'));
      await c.sleep(3000);
      // When an export is already waiting, the app downloads it straight away and
      // opens the share menu: close it.
      if (await c.find('dismiss popup', 1500).catch(() => null)) {
        await c.sleep(1200);
        await c.tap({ x: 330, y: 135 });
        await c.sleep(800);
      }
    },
    async wait(c) {
      // "Preparing your data": the row says "Preparing your export…" until it is ready.
      const ok = await c.find(c.m('common.actions.ok'), 4000).catch(() => null);
      if (ok) {
        await c.sleep(1500);
        await c.tap({ x: ok.x + ok.w / 2, y: ok.y + ok.h / 2 });
      }
      await c.waitFor(new RegExp(c.m('account.main.exportReady').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 120_000);
    },
    async ready(c) {
      await c.sleep(800);
      await c.tap(starts(c, 'account.main.downloadData'));
      await c.sleep(3500);
      // The share menu: close it without sending the file anywhere.
      await c.tap({ x: 330, y: 135 });
      await c.sleep(800);
    },
  },
});
export default flow;
