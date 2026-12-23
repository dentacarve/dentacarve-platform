import { adminFlow, afterRecording, cancel, dialog, nav, pick, pointAt, reason, retype, scrollTo, settle, sql } from '../lib-admin';
import { sleep } from '../media';
import type { WebFlow } from '../web/driver';

/**
 * Creates and saves a throwaway draft (never published), then removes that
 * draft again after recording. Customers only ever see published versions.
 */
const flow: WebFlow = adminFlow({
  article: 'admin-pricing-web',
  account: 'admin',
  start: '/admin',
  async prepare() {
    const drafts = sql(`select count(*) from "PricingRuleSet" where status='DRAFT'`);
    if (drafts !== '0') throw new Error('A price-list draft already exists: not touching it');
    const since = sql(`select to_char(now() at time zone 'UTC','YYYY-MM-DD HH24:MI:SS.MS')`);
    afterRecording(async () => {
      const sel = `select id from "PricingRuleSet" where status='DRAFT' and "createdAt" >= '${since}'`;
      const ids = sql(sel);
      sql(`delete from "PricingRule" where "ruleSetId" in (${sel}); delete from "PricingRuleSet" where id in (${sel});`);
      console.log(`removed demo price draft: ${ids.replace(/\n/g, ', ') || 'none'}`);
    });
    return {};
  },
  steps: {
    async open(c) {
      await nav(c, 'Pricing', /\/admin\/pricing/);
    },
    async draft(c) {
      await c.click(c.page.getByRole('button', { name: 'New draft' }));
      await dialog(c).waitFor();
    },
    async details(c) {
      const d = dialog(c);
      await pick(c, d.getByRole('combobox', { name: 'Price list' }), /^INR-DEFAULT/);
      await c.hover(d.getByLabel('Effective from'));
      await sleep(300);
      await reason(c, 'New year prices for crowns');
      await c.click(d.getByRole('button', { name: 'Create draft' }));
      await d.waitFor({ state: 'hidden', timeout: 15_000 });
      await settle(c);
    },
    async currency(c) {
      const r = c.page.getByRole('radio', { name: 'INR', exact: true });
      if (await r.count()) await c.click(r);
      else await c.hover(c.page.getByRole('heading', { name: 'Case type catalogue' }));
      await settle(c, 300);
    },
    async edit(c) {
      const cells = c.page.getByRole('spinbutton', { name: / price in INR$/ });
      await cells.first().waitFor();
      await retype(c, cells.nth(0), '1050');
      await sleep(300);
      await retype(c, cells.nth(1), '1500');
      await c.hover(c.page.getByRole('heading', { name: 'Case type catalogue' }));
    },
    async save(c) {
      const b = c.page.getByRole('button', { name: 'Save draft' });
      await scrollTo(c, b, 300);
      await c.click(b);
      await settle(c, 600);
    },
    async publish(c) {
      await c.click(c.page.getByRole('button', { name: /^Publish v\d+/ }));
      await dialog(c).waitFor();
      await reason(c, 'New year prices for crowns');
      await pointAt(c, dialog(c).getByRole('button', { name: 'Publish', exact: true }));
      await sleep(1000);
      await cancel(c);
    },
    async preview(c) {
      const h = c.page.getByRole('heading', { name: 'Price preview' });
      await scrollTo(c, h, 120);
      await pick(c, c.page.getByRole('combobox', { name: 'Case type' }), { index: 1 });
      await pick(c, c.page.getByRole('combobox', { name: 'Tier' }), { index: 1 });
      await settle(c, 400);
    },
  },
});
export default flow;
