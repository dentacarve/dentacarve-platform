import { nav, scrollTo, settle, adminFlow } from '../lib-admin';
import { sleep } from '../media';
import type { WebFlow } from '../web/driver';

const flow: WebFlow = adminFlow({
  article: 'admin-overview-web',
  account: 'admin',
  start: '/admin/cases',
  steps: {
    async open(c) {
      await nav(c, 'Overview', /\/admin$/);
    },
    async window(c) {
      await c.click(c.page.getByRole('radio', { name: '7 days' }));
      await settle(c, 500);
      await c.click(c.page.getByRole('radio', { name: '30 days' }));
      await settle(c, 300);
    },
    async cards(c) {
      const main = c.page.locator('main');
      for (const t of ['Open cases', 'SLA at risk', /^Revenue · /, 'Bank transfers to verify']) {
        await c.hover(main.getByText(t, typeof t === 'string' ? { exact: true } : undefined).first());
        await sleep(650);
      }
    },
    async queue(c) {
      await c.click(c.page.getByRole('link', { name: 'Open queue' }));
      await c.page.waitForURL(/\/admin\/payments/);
      await settle(c);
    },
    async charts(c) {
      await c.page.goBack();
      await c.page.waitForURL(/\/admin$/);
      await settle(c);
      for (const h of ['Revenue per day', 'Cases by status', 'SLA health', 'Designer utilisation']) {
        const el = c.page.getByRole('heading', { name: h });
        await scrollTo(c, el, 120);
        await c.hover(el);
        await sleep(500);
      }
    },
  },
});
export default flow;
