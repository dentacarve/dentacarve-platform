import { SCANS, demoPatient, glide, lead, localShareLink, pause, settle, sideNav } from '../lib-dentist';
import type { WebFlow } from '../web/driver';

/**
 * Connected scanners → Import from a link → Imported scans → teeth → Create order.
 * The "share link" is a local demo link to the fixture scan (no outside service).
 */
const flow: WebFlow = {
  article: 'dentist-scanners-web',
  account: 'dentist',
  start: '/app',
  prepare: async () => {
    const name = `${demoPatient()}-LowerJaw-prep.stl`;
    return { name, url: await localShareLink(SCANS.prep, name) };
  },
  steps: lead({
    async open(c) {
      await c.click(sideNav(c, '/app/scanners'));
      await settle(c, /\/app\/scanners/);
    },
    async link(c) {
      const box = c.page.getByRole('textbox', { name: c.m('account.scanners.downloadLink') });
      await glide(c, box, 0.35);
      await c.type(box, c.vars.url!);
      await c.click(c.page.getByRole('button', { name: c.m('account.scanners.import'), exact: true }));
      await c.page.getByText(c.m('account.scanners.scanImported')).first().waitFor({ timeout: 30_000 }).catch(() => undefined);
    },
    async imported(c) {
      const h = c.page.getByRole('heading', { name: c.m('account.scanners.imported') });
      await glide(c, h, 0.12);
      const item = c.page.getByRole('listitem').filter({ hasText: c.vars.name! }).first();
      await item.waitFor({ timeout: 20_000 });
      await c.hover(item.getByText(c.vars.name!).first());
    },
    async teeth(c) {
      const item = c.page.getByRole('listitem').filter({ hasText: c.vars.name! }).first();
      const teeth = item.getByRole('textbox', { name: c.m('account.scanners.teethFdi') });
      await c.click(teeth);
      await teeth.fill('');
      await teeth.pressSequentially('36', { delay: 160 });
    },
    async order(c) {
      const item = c.page.getByRole('listitem').filter({ hasText: c.vars.name! }).first();
      await c.click(item.getByRole('button', { name: c.m('account.scanners.createOrder') }));
      await settle(c, /\/app\/new/);
      await pause(800);
    },
  }),
};
export default flow;
