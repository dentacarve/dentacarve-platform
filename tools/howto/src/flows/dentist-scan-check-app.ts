import { screenElements, type AppFlow } from '../app/driver';
import { appFlow, pickFromFiles, scrollTo, tab, tapUntil, tpl } from '../lib-app';

/**
 * Uploads the demo STLs from Files → "DentaCarve samples" (slots 1–3) in a new
 * order, then shows the scan check. The order is left as a draft.
 */
const flow: AppFlow = appFlow({
  article: 'dentist-scan-check-app',
  steps: {
    async wait(c) {
      await c.sleep(500);
      await tab(c, 'New');
      await c.waitFor(c.m('order.titles.upload'), 10_000);
      await c.sleep(500);
      const add = (await screenElements()).filter((e) => e.label === c.m('order.upload.add')).sort((a, b) => a.y - b.y)[0]!;
      await c.tap({ x: add.x + add.w / 2, y: add.y + add.h / 2 });
      await pickFromFiles(c, [1, 2, 3]);
      await c.waitFor(tpl(c, 'order.upload.removeA11y'), 10_000);
      // "Checking your scans…"
      await scrollTo(c, new RegExp(`^(${c.m('order.scanCheck.title')}|${c.m('order.scanCheck.checking')})`), { at: 260, bottom: 500 }).catch(() => null);
      await c.sleep(800);
    },
    async read(c) {
      const verdicts = ['OK', 'WARN', 'BLOCK'].map((k) => c.m(`order.scanCheck.verdict.${k}`));
      await c.waitFor(new RegExp(`^(${verdicts.join('|')})$`), 60_000);
      await scrollTo(c, c.m('order.scanCheck.title'), { at: 200, bottom: 320 });
      await c.sleep(800);
    },
    async time(c) {
      await scrollTo(c, tpl(c, 'order.scanCheck.estimate'), { at: 560 });
      await c.sleep(600);
    },
    async again(c) {
      await tapUntil(c, c.m('order.scanCheck.checkAgain'), new RegExp(`^(${c.m('order.scanCheck.rechecking')}|${c.m('order.scanCheck.checking')})`), { wait: 4000, tries: 1 }).catch(() => null);
      await c.sleep(3000);
    },
  },
});
export default flow;
