import type { WebFlow } from '../web/driver';
import { designerCase, resetLocale, scrollTo, uploadCard, uploadZip, settle } from '../lib-designer';

const row = (c: Parameters<WebFlow['steps'][string]>[0], name: string) =>
  uploadCard(c).locator('li').filter({ hasText: name }).first();

const flow: WebFlow = {
  article: 'designer-exocad-file-names-web',
  account: 'designer',
  start: '/designer/cases/{id}',
  async prepare() {
    await resetLocale();
    const c = await designerCase('IN_DESIGN');
    await settle();
    return { id: c.id };
  },
  steps: {
    async zip(c) {
      const h = c.page.getByRole('heading', { name: c.m('designer.workbench.uploadDraft'), exact: true });
      await h.waitFor();
      await scrollTo(c, h, 120);
      await c.hover(uploadCard(c).getByText(c.m('designer.bundle.dropTitle')));
      await uploadZip(c);
    },
    async crown(c) {
      await c.hover(row(c, 'crown_cad'));
    },
    async die(c) {
      await c.hover(row(c, 'modeldie'));
    },
    async base(c) {
      await c.hover(row(c, 'modelbase'));
    },
    async extras(c) {
      await c.hover(row(c, '.constructionInfo'));
      await c.page.waitForTimeout(1200);
      await c.hover(row(c, 'DEMO.html'));
    },
    async check(c) {
      const card = uploadCard(c);
      for (const p of ['crown', 'die', 'base', 'html', 'construction']) {
        await c.hover(card.locator('li').filter({ hasText: c.m(`designer.workbench.parts.${p}`) }).first().getByText(c.m(`designer.workbench.parts.${p}`), { exact: true }));
        await c.page.waitForTimeout(500);
      }
    },
  },
};
export default flow;
