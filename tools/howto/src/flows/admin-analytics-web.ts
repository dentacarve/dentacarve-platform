import { adminFlow, nav, pick, scrollTo, settle } from '../lib-admin';
import { sleep } from '../media';
import type { WebFlow } from '../web/driver';

const flow: WebFlow = adminFlow({
  article: 'admin-analytics-web',
  account: 'admin',
  start: '/admin',
  steps: {
    async open(c) {
      await nav(c, 'Analytics', /\/admin\/analytics/);
    },
    async period(c) {
      await c.click(c.page.getByRole('button', { name: 'Last 90 days' }));
      await settle(c, 500);
      await pick(c, c.page.getByRole('combobox', { name: 'Platform' }), 'Web');
      await settle(c, 400);
    },
    async totals(c) {
      const main = c.page.locator('main');
      for (const t of ['Visitors', 'Sessions', 'Sign-ups', 'Paid orders', 'Revenue']) {
        await c.hover(main.getByText(t, { exact: true }).first());
        await sleep(450);
      }
    },
    async funnel(c) {
      const h = c.page.getByRole('heading', { name: 'Conversion funnel' });
      await scrollTo(c, h, 110);
      await c.hover(h);
    },
    async sources(c) {
      for (const n of ['Daily trend', 'Acquisition', 'Top pages', 'Top CTAs', 'Top events']) {
        const h = c.page.getByRole('heading', { name: n });
        if (!(await h.count())) continue;
        await scrollTo(c, h, 110);
        await c.hover(h);
        await sleep(350);
      }
    },
    async explore(c) {
      c.page.context().on('page', (p) => void p.close().catch(() => undefined));
      await scrollTo(c, c.page.getByRole('heading', { name: 'Events explorer' }), 100);
      await pick(c, c.page.getByRole('combobox', { name: 'Category' }), { index: 1 }).catch(() => undefined);
      await settle(c, 500);
      await c.click(c.page.getByRole('button', { name: 'Export CSV' }));
      await sleep(500);
    },
  },
});
export default flow;
