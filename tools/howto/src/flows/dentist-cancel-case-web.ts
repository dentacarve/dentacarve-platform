import { freshCase, glide, lead, pause, settle, sideNav } from '../lib-dentist';
import type { WebFlow } from '../web/driver';

/** Cancel a case that is still waiting in the queue. */
const flow: WebFlow = {
  article: 'dentist-cancel-case-web',
  account: 'dentist',
  start: '/app',
  prepare: async () => {
    const c = await freshCase('READY_FOR_ASSIGNMENT');
    return { id: c.id, ref: c.reference };
  },
  steps: lead({
    async open(c) {
      await c.click(sideNav(c, '/app/cases'));
      await settle(c, /\/app\/cases/);
      await pause(400);
      await c.click(c.page.getByRole('link', { name: c.vars.ref!, exact: true }));
      await settle(c, new RegExp(`/app/cases/${c.vars.id}`));
    },
    async cancel(c) {
      const btn = c.page.getByRole('button', { name: c.m('portal.detail.cancelCase') });
      await glide(c, btn, 0.5);
      await c.click(btn);
      await c.page.getByRole('dialog').waitFor();
    },
    async reason(c) {
      // The dialog has no reason box on screen (see report): show the title and warning instead.
      const dlg = c.page.getByRole('dialog');
      const box = dlg.getByRole('textbox');
      if (await box.count()) await c.type(box.first(), 'Patient chose a different treatment plan.');
      else {
        await c.hover(dlg.getByRole('heading').first());
        await pause(800);
        await c.hover(dlg.getByText(c.m('portal.detail.cancelDesc')));
      }
    },
    async confirm(c) {
      await c.click(c.page.getByRole('dialog').getByRole('button', { name: c.m('portal.detail.cancelConfirm'), exact: true }));
      await c.page.getByRole('dialog').waitFor({ state: 'hidden', timeout: 15_000 });
      await c.page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
      await pause(800);
    },
  }),
};
export default flow;
