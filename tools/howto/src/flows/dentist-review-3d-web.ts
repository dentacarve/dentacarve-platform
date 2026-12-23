import { glide, lead, orbit, pause, settle, twoDraftCase } from '../lib-dentist';
import type { WebFlow } from '../web/driver';

/** Review page: turn and zoom the model, display modes, reset, compare drafts, 3D HTML file. */
const flow: WebFlow = {
  article: 'dentist-review-3d-web',
  account: 'dentist',
  start: '/app/cases/{id}',
  // Two drafts, so "Design version" has something to compare.
  prepare: async () => {
    const c = await twoDraftCase();
    return { id: c.id, ref: c.reference };
  },
  steps: lead({
    async open(c) {
      await c.click(c.page.getByRole('link', { name: c.m('portal.detail.viewDesign') }));
      await settle(c, /\/review/);
      await c.page.locator('canvas').first().waitFor({ timeout: 20_000 });
      await pause(1200);
    },
    async rotate(c) {
      await orbit(c, c.page.locator('canvas').first());
    },
    async mode(c) {
      const group = c.page.getByRole('radiogroup', { name: c.m('portal.review.displayMode') });
      for (const k of ['margin', 'wire', 'solid']) {
        await c.click(group.getByRole('radio', { name: c.m(`portal.review.modes.${k}`) }));
        await pause(1100);
      }
    },
    async reset(c) {
      await c.click(c.page.getByRole('button', { name: c.m('portal.review.resetView') }));
      await pause(500);
    },
    async version(c) {
      const group = c.page.getByRole('radiogroup', { name: c.m('portal.review.designVersion') });
      await c.click(group.getByRole('radio').first());
      await pause(1600);
      await c.click(group.getByRole('radio').last());
    },
    async html(c) {
      const view = c.page.getByRole('button', { name: c.m('caseKit.html.view') }).first();
      await glide(c, view, 0.45);
      await c.click(view);
      await pause(3500);
      await c.click(c.page.getByRole('button', { name: c.m('caseKit.html.close') }).first());
      await pause(400);
      await c.hover(c.page.getByRole('button', { name: c.m('caseKit.html.download') }).first());
    },
  }),
};
export default flow;
