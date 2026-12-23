import { adminFlow, nav, scrollTo, settle } from '../lib-admin';
import { sleep } from '../media';
import type { WebFlow } from '../web/driver';

/** Switches here save immediately, so they are only pointed at. "Sync" runs for real on a demo mock connection. */
const flow: WebFlow = adminFlow({
  article: 'admin-scanner-integrations-web',
  account: 'admin',
  start: '/admin',
  steps: {
    async open(c) {
      await nav(c, 'Scanner integrations', /\/admin\/integrations/);
    },
    async connectors(c) {
      await scrollTo(c, c.page.getByRole('heading', { name: 'Connectors' }), 120);
      for (const n of ['Enable Medit Link', 'Enable 3Shape Communicate / Unite', 'Enable Demo scanner cloud']) {
        const s = c.page.getByRole('switch', { name: n });
        if (await s.count()) {
          await c.hover(s);
          await sleep(450);
        }
      }
    },
    async sync(c) {
      await scrollTo(c, c.page.getByRole('heading', { name: 'Sync options' }), 120);
      await c.hover(c.page.getByRole('switch', { name: 'Hourly polling' }));
      await sleep(600);
      await c.hover(c.page.getByRole('switch', { name: 'Auto-create drafts' }));
    },
    async connections(c) {
      await scrollTo(c, c.page.getByRole('heading', { name: 'Connections' }), 120);
      const row = c.page.getByRole('row').filter({ hasText: 'Pay-per-case Dental Studio' }).first();
      await c.click(row.getByRole('button', { name: 'Sync' }));
      await settle(c, 900);
    },
    async log(c) {
      const h = c.page.getByRole('heading', { name: 'Sync log' });
      await scrollTo(c, h, 120);
      await c.hover(c.page.getByRole('row').nth(1));
    },
  },
});
export default flow;
