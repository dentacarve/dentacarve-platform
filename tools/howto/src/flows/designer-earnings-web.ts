import type { WebFlow } from '../web/driver';
import { resetLocale, scrollTo, settle } from '../lib-designer';

const flow: WebFlow = {
  article: 'designer-earnings-web',
  account: 'designer',
  start: '/designer',
  async prepare() {
    await resetLocale();
    await settle();
    return {};
  },
  steps: {
    async open(c) {
      await c.click(c.page.getByRole('link', { name: c.m('common.navItems./designer/earnings'), exact: true }));
      await c.page.getByRole('heading', { name: c.m('designer.earnings.title'), level: 1 }).waitFor();
      await c.page.waitForLoadState('networkidle').catch(() => undefined);
    },
    async cards(c) {
      for (const k of ['pending', 'approved', 'paid']) {
        await c.hover(c.page.getByText(c.m(`designer.earnings.${k}Hint`)));
        await c.page.waitForTimeout(800);
      }
    },
    async ledger(c) {
      const sel = c.page.locator('#e-status');
      await c.click(sel);
      await c.page.keyboard.press('Escape');
      await sel.selectOption('PENDING');
      await c.page.waitForTimeout(1200);
      await c.hover(c.page.getByRole('table').first());
    },
    async month(c) {
      const h = c.page.getByRole('heading', { name: c.m('designer.earnings.statement') });
      await scrollTo(c, h, 300);
      const sel = c.page.locator('#ds-month');
      await c.click(sel);
      await c.page.keyboard.press('Escape');
      const values = await sel.locator('option').evaluateAll((o) => o.map((x) => (x as HTMLOptionElement).value));
      if (values[1]) {
        await sel.selectOption(values[1]);
        await c.page.waitForTimeout(1200);
      }
      await sel.selectOption(values[0]!);
    },
    async pdf(c) {
      const popup = c.page.context().waitForEvent('page', { timeout: 10_000 }).catch(() => null);
      await c.click(c.page.getByRole('button', { name: 'PDF' }));
      const p = await popup;
      await p?.waitForLoadState().catch(() => undefined);
      await p?.close().catch(() => undefined);
    },
  },
};
export default flow;
