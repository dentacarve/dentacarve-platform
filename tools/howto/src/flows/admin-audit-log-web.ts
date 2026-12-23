import { adminFlow, nav, scrollTo, settle } from '../lib-admin';
import { sleep } from '../media';
import type { WebFlow } from '../web/driver';

const flow: WebFlow = adminFlow({
  article: 'admin-audit-log-web',
  account: 'admin',
  start: '/admin',
  steps: {
    async open(c) {
      await nav(c, 'Audit log', /\/admin\/audit/);
    },
    async filter(c) {
      await c.type(c.page.getByLabel('Entity', { exact: true }), 'Case');
      await settle(c, 500);
      for (const l of ['Action', 'Actor user id', 'From', 'To']) {
        await c.hover(c.page.getByLabel(l, { exact: true }));
        await sleep(350);
      }
    },
    async expand(c) {
      await c.click(c.page.getByRole('button', { name: 'Show before and after' }).first());
      await sleep(600);
    },
    async more(c) {
      const b = c.page.getByRole('button', { name: 'Load more' });
      await scrollTo(c, b, 600);
      await c.click(b);
      await settle(c, 500);
    },
  },
});
export default flow;
