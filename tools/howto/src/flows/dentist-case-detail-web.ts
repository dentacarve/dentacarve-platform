import { freshCase, glide, lead, pause, settle, sideNav } from '../lib-dentist';
import type { WebFlow } from '../web/driver';

/** A case page with a draft ready: next-step box, summary, drafts, notes and chat. */
const flow: WebFlow = {
  article: 'dentist-case-detail-web',
  account: 'dentist',
  start: '/app',
  prepare: async () => {
    const c = await freshCase('PREVIEW_READY');
    return { id: c.id, ref: c.reference };
  },
  steps: lead({
    async open(c) {
      await c.click(sideNav(c, '/app/cases'));
      await settle(c, /\/app\/cases/);
      await pause(500);
      await c.click(c.page.getByRole('link', { name: c.vars.ref!, exact: true }));
      await settle(c, new RegExp(`/app/cases/${c.vars.id}`));
    },
    async banner(c) {
      await c.hover(c.page.getByRole('heading', { name: c.m('portal.detail.draftReady', { n: 1 }) }));
      await pause(700);
      await c.hover(c.page.getByRole('link', { name: c.m('portal.detail.viewDesign') }));
    },
    async summary(c) {
      const h = c.page.getByRole('heading', { name: c.m('portal.detail.summary'), exact: true });
      await c.hover(h);
      for (const k of ['turnaround', 'due', 'teeth', 'price', 'files']) {
        const row = c.page.getByText(c.m(`portal.detail.${k}`), { exact: true }).first();
        if (await row.isVisible().catch(() => false)) {
          await c.hover(row);
          await pause(350);
        }
      }
    },
    async drafts(c) {
      await glide(c, c.page.getByRole('heading', { name: c.m('caseKit.drafts.title') }), 0.15);
      await c.click(c.page.getByRole('button', { name: c.m('caseKit.html.view') }).first());
      await pause(3500);
      await c.click(c.page.getByRole('button', { name: c.m('caseKit.html.close') }).first());
      await pause(400);
      await c.hover(c.page.getByRole('button', { name: c.m('caseKit.html.download') }).first());
    },
    async notes(c) {
      const box = c.page.locator('#note-body');
      await glide(c, box, 0.45);
      await c.type(box, 'Patient prefers a slightly lighter shade. A1 is fine if it matches 35.');
      await c.click(c.page.locator('form:has(#note-body)').getByRole('button', { name: c.m('portal.detail.send') }));
      await pause(800);
    },
    async chat(c) {
      const chat = c.page.getByRole('region', { name: c.m('portal.detail.chatLabel') });
      await glide(c, chat, 0.12);
      await c.hover(chat.getByRole('textbox', { name: c.m('caseKit.chat.message') }));
    },
  }),
};
export default flow;
