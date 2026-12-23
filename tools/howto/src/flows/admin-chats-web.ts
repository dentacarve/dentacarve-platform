import { demoCase } from '../fixtures';
import { api, nav, settle, adminFlow } from '../lib-admin';
import { sleep } from '../media';
import type { WebFlow } from '../web/driver';

/** A fresh demo case where the demo dentist shares contact details (masked, flagged for review). */
const flow: WebFlow = adminFlow({
  article: 'admin-chats-web',
  account: 'admin',
  start: '/admin',
  async prepare() {
    const k = await demoCase('ASSIGNED', { patient: 'DEMO-CHAT' });
    for (const body of [
      'Hi, please keep the contact with 37 light.',
      'If anything is unclear call me on 98765 43210.',
    ])
      await api('POST', `/cases/${k.id}/chat`, { as: 'dentist', body: { body } });
    return { ref: k.reference };
  },
  steps: {
    async open(c) {
      await nav(c, 'Chats', /\/admin\/chats$/);
    },
    async filter(c) {
      await c.click(c.page.getByRole('radio', { name: 'Warnings' }));
      await settle(c, 700);
      await c.click(c.page.getByRole('radio', { name: 'Unreviewed' }));
      await settle(c, 400);
    },
    async search(c) {
      await c.type(c.page.getByRole('textbox', { name: 'Search by case reference' }), c.vars.ref!);
      await settle(c, 500);
    },
    async thread(c) {
      await c.click(c.page.getByRole('link', { name: c.vars.ref!, exact: true }));
      await c.page.waitForURL(/\/admin\/chats\/.+/);
      await settle(c);
    },
    async compare(c) {
      await c.hover(c.page.getByText('If anything is unclear call me on 98765 43210.', { exact: true }).first());
      await sleep(800);
      await c.hover(c.page.getByText(/^Recipient saw/).first());
      await sleep(600);
      const ai = c.page.getByText(/^AI: /).first();
      if (await ai.count()) await c.hover(ai);
    },
    async mark(c) {
      await c.click(c.page.getByRole('button', { name: 'Mark reviewed' }).first());
      await settle(c, 600);
      const all = c.page.getByRole('button', { name: /^Mark all reviewed/ });
      if (await all.count()) {
        await c.click(all);
        await settle(c, 500);
      }
    },
  },
});
export default flow;
