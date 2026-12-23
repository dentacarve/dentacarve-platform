import { adminFlow, nav, pick, pointAt, scrollTo, settle } from '../lib-admin';
import { sleep } from '../media';
import type { WebFlow } from '../web/driver';

/** "Run in background" is only pointed at (it would queue a job and email the demo admin). */
const flow: WebFlow = adminFlow({
  article: 'admin-reports-web',
  account: 'admin',
  start: '/admin',
  steps: {
    async open(c) {
      await nav(c, 'Reports', /\/admin\/reports/);
    },
    async report(c) {
      await c.click(c.page.getByRole('tab', { name: 'SLA performance' }));
      await sleep(500);
      await c.click(c.page.getByRole('tab', { name: 'Designer productivity' }));
      await sleep(500);
      await c.click(c.page.getByRole('tab', { name: 'Revenue' }));
    },
    async period(c) {
      const from = c.page.getByLabel('From', { exact: true });
      await c.hover(from);
      await from.fill('2026-12-01');
      await sleep(300);
      const to = c.page.getByLabel('To', { exact: true });
      await c.hover(to);
      await to.fill('2026-12-22');
      await pick(c, c.page.getByRole('combobox', { name: 'Group by' }), 'Week');
    },
    async run(c) {
      await c.click(c.page.getByRole('button', { name: 'Run', exact: true }));
      await settle(c, 900);
    },
    async download(c) {
      c.page.context().on('page', (p) => void p.close().catch(() => undefined));
      await scrollTo(c, c.page.getByRole('heading', { name: 'Run a report' }), 110).catch(() => undefined);
      await c.click(c.page.getByRole('button', { name: 'CSV', exact: true }));
      await sleep(600);
      await c.hover(c.page.getByRole('button', { name: 'PDF', exact: true }));
    },
    async background(c) {
      await pointAt(c, c.page.getByRole('button', { name: 'Run in background' }));
      await sleep(600);
      await scrollTo(c, c.page.getByRole('heading', { name: 'Recent runs' }), 140);
      await c.hover(c.page.getByRole('heading', { name: 'Recent runs' }));
    },
  },
});
export default flow;
