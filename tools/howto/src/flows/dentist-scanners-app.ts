import { screenElements, type AppFlow } from '../app/driver';
import { appFlow, escape, scrollTo, starts, tab, tapUntil } from '../lib-app';
import { SCANS, demoPatient, localShareLink } from '../lib-dentist';

/**
 * The "download link" is a demo STL served on this computer for the recording
 * (the API fetches it like a Dropbox or scanner-portal link). Demo data only.
 */
const flow: AppFlow = appFlow({
  article: 'dentist-scanners-app',
  prepare: async () => {
    const name = `${demoPatient()}-LowerJaw-prep.stl`;
    return { name, url: await localShareLink(SCANS.prep, name) };
  },
  steps: {
    async open(c) {
      await c.sleep(600);
      await tab(c, 'Account');
      await c.sleep(900);
      // The Account list may still be scrolled down from before: back to the top.
      // (Default-size swipes: a longer one would start at the top edge and open the system shade.)
      await c.scroll('down');
      await c.scroll('down');
      await c.scroll('down');
      await tapUntil(c, starts(c, 'account.scanners.title'), c.m('account.scanners.subtitle'), { wait: 8000 });
      await c.sleep(600);
    },
    async paste(c) {
      await scrollTo(c, c.m('account.scanners.linkA11y'), { at: 450 });
      await c.tap(c.m('account.scanners.linkA11y'));
      await c.sleep(400);
      await c.type(c.vars.url!);
      await c.sleep(500);
      await c.tap(c.m('account.scanners.import.action'));
      await c.sleep(1500);
    },
    async imported(c) {
      const mine = new RegExp(escape(c.vars.name!));
      await c.waitFor(mine, 20_000).catch(() => null);
      await scrollTo(c, mine, { at: 330 });
      await c.sleep(800);
    },
    async teeth(c) {
      const name = await scrollTo(c, new RegExp(escape(c.vars.name!)), { at: 300 });
      // The first "Create order" under our scan.
      const btn = (await screenElements())
        .filter((e) => e.label === c.m('account.scanners.createOrder') && e.y > name.y)
        .sort((a, b) => a.y - b.y)[0];
      if (!btn) throw new Error('No "Create order" under the imported scan');
      await c.tap({ x: btn.x + btn.w / 2, y: btn.y + btn.h / 2 });
      await c.sleep(1200);
      // The teeth field (it has no accessibility label: find it by its placeholder).
      const placeholder = c.m('account.scanners.teeth.placeholder');
      const field = () =>
        screenElements().then((els) => els.find((e) => e.type === 'TextField' && e.y > name.y && (e.value === placeholder || /^[\d, ]+$/.test(e.value ?? ''))));
      const f = await field();
      if (f) await c.tap({ x: f.x + f.w / 2, y: f.y + f.h / 2 });
      await c.sleep(500);
      for (const ch of '36') {
        await c.type(ch);
        await c.sleep(250);
      }
      const v = (await field())?.value;
      if (v !== '36') throw new Error(`Teeth field says "${v}"`);
      await c.sleep(400);
    },
    async order(c) {
      const field = (await screenElements()).find((e) => e.type === 'TextField' && e.value === '36');
      const btn = (await screenElements())
        .filter((e) => e.label === c.m('account.scanners.createOrder') && (!field || e.y > field.y))
        .sort((a, b) => a.y - b.y)[0];
      if (!btn) throw new Error('No "Create order" button');
      await c.tap({ x: btn.x + btn.w / 2, y: btn.y + btn.h / 2 });
      await c.sleep(3500);
    },
  },
});
export default flow;
