import type { WebFlow } from '../web/driver';
import { designerCase, resetLocale, scrollTo, settle } from '../lib-designer';

const flow: WebFlow = {
  article: 'designer-workbench-web',
  account: 'designer',
  start: '/designer',
  async prepare() {
    await resetLocale();
    const c = await designerCase('ASSIGNED');
    await settle();
    return { id: c.id, ref: c.reference };
  },
  steps: {
    async open(c) {
      const row = c.page.getByRole('row').filter({ hasText: c.vars.ref! });
      await row.waitFor();
      await c.hover(row.getByText(c.vars.ref!));
      await c.click(row.getByRole('link', { name: c.m('designer.common.open') }));
      await c.page.waitForURL(/\/designer\/cases\//);
      await c.page.getByText(c.m('designer.workbench.identityHidden')).waitFor();
      await c.page.waitForLoadState('networkidle').catch(() => undefined);
    },
    async privacy(c) {
      await c.hover(c.page.getByText(c.m('designer.workbench.identityHidden')));
    },
    async sla(c) {
      await c.hover(c.page.locator('main .bg-warning-bg').first());
    },
    async timer(c) {
      await c.hover(c.page.getByText(c.m('designer.workbench.workTimer')));
      await c.page.waitForTimeout(500);
      await c.click(c.page.getByRole('button', { name: c.m('designer.workbench.pause'), exact: true }));
      await c.page.waitForTimeout(1200);
      await c.click(c.page.getByRole('button', { name: c.m('designer.workbench.resume'), exact: true }));
    },
    async columns(c) {
      await c.hover(c.page.getByRole('heading', { name: c.m('designer.brief.fromDoctor') }));
      await c.page.waitForTimeout(900);
      await c.hover(c.page.getByRole('heading', { name: c.m('designer.workbench.viewer') }));
      await c.page.waitForTimeout(900);
      await c.hover(c.page.getByRole('heading', { name: c.m('designer.workbench.notes'), exact: true }));
      await c.page.waitForTimeout(900);
      await c.hover(c.page.getByRole('heading', { name: c.m('designer.workbench.uploadDraft') }));
    },
    async bottom(c) {
      const h = c.page.getByRole('heading', { name: c.m('designer.workbench.draftHistory') });
      await scrollTo(c, h, 200);
      await c.hover(h);
      await c.page.waitForTimeout(800);
      await c.hover(c.page.getByRole('heading', { name: c.m('designer.workbench.chat') }));
    },
  },
};
export default flow;
