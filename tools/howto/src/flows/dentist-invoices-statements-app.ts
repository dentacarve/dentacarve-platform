import { screenElements, type AppFlow } from '../app/driver';
import { appFlow, back, scrollTo, starts, tab, tapUntil, tpl } from '../lib-app';

/** The iOS share sheet is out of process: dismiss it by tapping above it. */
const dismissShareSheet = (c: Parameters<AppFlow['steps'][string]>[0]) => c.tap({ x: 214, y: 230 });

const flow: AppFlow = appFlow({
  article: 'dentist-invoices-statements-app',
  steps: {
    async account(c) {
      await c.sleep(700);
      await tab(c, 'Account');
      await c.sleep(900);
    },
    async invoices(c) {
      await scrollTo(c, starts(c, 'account.invoices.title'), { at: 420 });
      await tapUntil(c, starts(c, 'account.invoices.title'), tpl(c, 'account.invoices.rowA11y'), { wait: 8000 });
      await c.sleep(800);
    },
    async 'open-invoice'(c) {
      await tapUntil(c, tpl(c, 'account.invoices.rowA11y'), c.m('account.pdf.share'), { wait: 10_000 });
      await c.sleep(2200);
      await c.tap(c.m('account.pdf.share'));
      await c.sleep(2600);
      await dismissShareSheet(c);
      await c.sleep(900);
    },
    async statements(c) {
      await back(c);
      await c.sleep(900);
      await back(c);
      await c.sleep(900);
      await tapUntil(c, starts(c, 'account.statements.title'), c.m('account.statements.casesSent'), { wait: 8000 });
      await c.sleep(800);
    },
    async month(c) {
      // Last month (the month chips run newest first).
      const chips = (await screenElements())
        .filter((e) => /\d{4}$/.test(e.label) && e.y > 100 && e.y < 300 && e.x < 428)
        .sort((a, b) => a.x - b.x);
      const prev = chips[1] ?? chips[0]!;
      await c.tap({ x: prev.x + prev.w / 2, y: prev.y + prev.h / 2 });
      await c.sleep(1500);
      await scrollTo(c, c.m('account.statements.downloadPdf'), { at: 600 });
      await tapUntil(c, c.m('account.statements.downloadPdf'), c.m('account.pdf.share'), { wait: 12_000 });
      await c.sleep(2500);
    },
  },
});
export default flow;
