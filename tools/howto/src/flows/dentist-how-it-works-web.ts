import { clinicCases, freshCase, glide, go, lead, orbit, pause, releasedCase, sideNav } from '../lib-dentist';
import type { WebFlow } from '../web/driver';

/** Overview: new order, a case in design, chat, 3D preview, approve or change, pay, download. */
const flow: WebFlow = {
  article: 'dentist-how-it-works-web',
  account: 'dentist',
  start: '/app',
  prepare: async () => {
    const design = await freshCase('IN_DESIGN');
    const preview = await freshCase('PREVIEW_READY');
    const done =
      (await clinicCases()).find((x) => x.status === 'FILES_RELEASED' && x.reference.startsWith('DF-')) ??
      (await releasedCase());
    return { design: design.id, preview: preview.id, done: done.id };
  },
  steps: lead({
    async upload(c) {
      await c.click(sideNav(c, '/app/new'));
      await c.page.waitForURL(/\/app\/new/);
      await pause(800);
      await c.hover(c.page.locator('[data-testid^="drop-"]').first());
      await pause(900);
      await c.hover(c.page.getByRole('complementary', { name: c.m('account.newOrder.summary') }));
    },
    async design(c) {
      await go(c, `/app/cases/${c.vars.design}`);
      await c.hover(c.page.getByRole('heading', { level: 1 }).first());
      await pause(600);
      await c.hover(c.page.getByRole('heading', { name: c.m('portal.detail.status'), exact: true }));
    },
    async chat(c) {
      const chat = c.page.getByRole('region', { name: c.m('portal.detail.chatLabel') });
      await glide(c, chat, 0.1);
      await c.hover(chat.getByRole('textbox', { name: c.m('caseKit.chat.message') }));
    },
    async preview(c) {
      await go(c, `/app/cases/${c.vars.preview}/review`);
      const canvas = c.page.locator('canvas').first();
      await canvas.waitFor({ timeout: 20_000 });
      await pause(800);
      await orbit(c, canvas);
    },
    async decide(c) {
      await c.hover(c.page.getByTestId('approve'));
      await pause(1200);
      await c.hover(c.page.getByTestId('request-changes'));
    },
    async pay(c) {
      await go(c, '/app/billing');
      await c.hover(c.page.getByRole('region', { name: c.m('account.billing.currentPlan') }).getByRole('heading').first());
      await pause(700);
      const methods = c.page.getByRole('heading', { name: c.m('account.billing.paymentMethods') });
      await glide(c, methods, 0.3);
      await c.hover(methods);
    },
    async download(c) {
      await go(c, `/app/cases/${c.vars.done}`);
      const h = c.page.getByRole('heading', { name: c.m('portal.detail.finalFiles') });
      await h.waitFor({ timeout: 20_000 });
      await glide(c, h, 0.25);
      await c.hover(c.page.getByRole('button', { name: c.m('portal.detail.downloadAll') }));
    },
  }),
};
export default flow;
