import { nav, retype, saveButNotReally, adminFlow } from '../lib-admin';
import { sleep } from '../media';
import type { WebFlow } from '../web/driver';

/** A new pack is filled in and then discarded: the live packs are not changed. */
const flow: WebFlow = adminFlow({
  article: 'admin-credit-packs-web',
  account: 'admin',
  start: '/admin',
  steps: {
    async open(c) {
      await nav(c, 'Credit packs', /\/admin\/credit-packs/);
    },
    async enable(c) {
      await c.hover(c.page.getByRole('switch', { name: 'Top-ups enabled' }));
    },
    async expiry(c) {
      await retype(c, c.page.getByRole('spinbutton', { name: 'Bought credits expire after (days)' }), '180');
    },
    async add(c) {
      await c.click(c.page.getByRole('button', { name: 'Add pack' }));
      await sleep(400);
    },
    async details(c) {
      const pack = c.page.locator('main').getByRole('listitem').last();
      await retype(c, pack.getByRole('textbox', { name: 'Code' }), 'PACK_50');
      await c.type(pack.getByRole('textbox', { name: 'Label' }), '50 credits');
      await retype(c, pack.getByRole('spinbutton', { name: 'Credits' }), '50');
      // A new pack starts switched off (credit-packs.tsx:115); switch it on (local edit only).
      const on = pack.getByRole('switch').first();
      if ((await on.getAttribute('aria-checked')) !== 'true') await c.click(on);
      else await c.hover(on);
    },
    async price(c) {
      const pack = c.page.locator('main').getByRole('listitem').last();
      // The new pack copies the INR and USD prices; set INR and add a EUR price.
      await retype(c, pack.getByRole('spinbutton', { name: 'INR' }), '100000');
      await c.type(pack.getByRole('textbox', { name: 'Add currency' }), 'EUR');
      await c.click(pack.getByRole('button', { name: 'Add price' }));
      await sleep(300);
      await retype(c, pack.getByRole('spinbutton', { name: 'EUR' }), '1100');
    },
    async save(c) {
      await saveButNotReally(c, 'Save packs', 'New 50-credit pack for large labs');
    },
  },
});
export default flow;
