import type { WebFlow } from '../web/driver';
import { designerCase, resetLocale, scrollTo, settle } from '../lib-designer';

const flow: WebFlow = {
  article: 'designer-self-check-web',
  account: 'designer',
  start: '/designer/cases/{id}',
  async prepare() {
    await resetLocale();
    const c = await designerCase('IN_DESIGN');
    await settle();
    return { id: c.id };
  },
  steps: {
    async find(c) {
      const h = c.page.getByRole('heading', { name: c.m('designer.workbench.selfCheck'), exact: true });
      await h.waitFor();
      await scrollTo(c, h, 140);
      await c.hover(h);
      await c.page.waitForTimeout(500);
      await c.hover(c.page.getByText(c.m('designer.workbench.selfCheckProgress', { done: 0, total: 7 })).or(c.page.getByText(/^\d+ (of|sur|из|من) \d+/)).first());
    },
    async check(c) {
      const items = c.page.locator('section').filter({ has: c.page.getByRole('heading', { name: c.m('designer.workbench.selfCheck'), exact: true }) }).first().getByRole('checkbox');
      const n = await items.count();
      for (let i = 0; i < n; i++) {
        await c.hover(items.nth(i));
        await c.page.waitForTimeout(250);
      }
    },
    async tick(c) {
      const card = c.page.locator('section').filter({ has: c.page.getByRole('heading', { name: c.m('designer.workbench.selfCheck'), exact: true }) }).first();
      const rows = card.locator('li');
      const n = await rows.count();
      for (let i = 0; i < n; i++) {
        const row = rows.nth(i);
        if ((await row.textContent())?.includes(c.m('designer.workbench.optional'))) continue;
        await c.click(row.getByRole('checkbox'));
      }
    },
  },
};
export default flow;
