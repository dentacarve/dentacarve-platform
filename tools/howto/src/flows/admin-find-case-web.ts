import { nav, pick, settle, sql, adminFlow } from '../lib-admin';
import { openFromList } from '../lib-cases';
import { sleep } from '../media';
import type { WebFlow } from '../web/driver';

const flow: WebFlow = adminFlow({
  article: 'admin-find-case-web',
  account: 'admin',
  start: '/admin',
  async prepare() {
    // A recent demo case (no new data needed to look one up).
    const ref = sql(
      `select c.reference from "Case" c join "Organization" o on o.id=c."organizationId" ` +
        `where o."displayName"='Demo Dental Clinic' and c.reference like 'DF-%' and c.status='IN_DESIGN' order by c."createdAt" desc limit 1`,
    );
    return { ref };
  },
  steps: {
    async open(c) {
      await nav(c, 'Cases', /\/admin\/cases$/);
    },
    async search(c) {
      await c.type(c.page.getByRole('textbox', { name: 'Search' }), c.vars.ref!);
      await sleep(600);
      await c.hover(c.page.getByRole('row').filter({ hasText: c.vars.ref! }).first());
    },
    async filters(c) {
      await c.page.getByRole('textbox', { name: 'Search' }).fill('');
      await pick(c, c.page.getByRole('combobox', { name: 'Status' }), 'In design');
      await settle(c, 300);
      await pick(c, c.page.getByRole('combobox', { name: 'Case type' }), 'Crown');
      await settle(c, 300);
      await pick(c, c.page.getByRole('combobox', { name: 'Tier' }), 'Standard (24 h)');
      await settle(c, 300);
      await pick(c, c.page.getByRole('combobox', { name: 'SLA' }), 'Any');
      await settle(c, 300);
    },
    async 'open-case'(c) {
      const row = c.page.getByRole('row').filter({ hasText: c.vars.ref! });
      const target = (await row.count()) ? row.first() : c.page.getByRole('row').nth(1);
      await c.click(target.getByRole('link', { name: 'Open' }));
      await c.page.waitForURL(/\/admin\/cases\/[^/]+$/, { timeout: 30_000 });
      await settle(c);
    },
  },
});
export default flow;
