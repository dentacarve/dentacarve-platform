import type { WebFlow } from '../web/driver';
import { designerCase, resetLocale, scrollTo, settle } from '../lib-designer';

const flow: WebFlow = {
  article: 'designer-approval-and-release-web',
  account: 'designer',
  start: '/designer',
  async prepare() {
    await resetLocale();
    const c = await designerCase('AWAITING_PAYMENT');
    await settle();
    return { id: c.id, ref: c.reference };
  },
  steps: {
    async open(c) {
      await c.page.getByRole('heading', { name: c.m('designer.queue.title') }).waitFor();
      const row = c.page.getByRole('row').filter({ hasText: c.vars.ref! });
      if (await row.first().isVisible({ timeout: 5000 }).catch(() => false)) {
        await scrollTo(c, row, 300);
        await c.click(row.getByRole('link', { name: c.m('designer.common.open') }));
      } else {
        // Approved cases leave "My queue" (app behaviour): open the case page by its link instead.
        await c.hover(c.page.getByRole('heading', { name: c.m('designer.queue.queueTitle'), exact: true }));
        await c.page.waitForTimeout(800);
        await c.page.goto(`${new URL(c.page.url()).origin}/designer/cases/${c.vars.id}?lang=${c.locale}`);
      }
      await c.page.waitForURL(/\/designer\/cases\//);
      await c.page.getByText(c.m('designer.workbench.identityHidden')).waitFor();
      await c.page.waitForLoadState('networkidle').catch(() => undefined);
    },
    async approval(c) {
      const h = c.page.getByRole('heading', { name: c.m('designer.brief.doctorApproval') });
      await c.hover(h);
      await c.page.waitForTimeout(600);
      await c.hover(c.page.getByText(c.m('designer.brief.approval.APPROVED')).first());
    },
    async final(c) {
      const h = c.page.getByRole('heading', { name: c.m('designer.brief.finalFiles') });
      await scrollTo(c, h, 200);
      await c.hover(h);
      await c.page.waitForTimeout(600);
      await c.hover(c.page.getByText(c.m('designer.brief.finalLocked', { n: 1 })).or(c.page.getByText(c.m('designer.brief.finalReleased', { n: 1 }))).first());
    },
    async history(c) {
      const h = c.page.getByRole('heading', { name: c.m('designer.workbench.draftHistory') });
      await scrollTo(c, h, 200);
      await c.hover(h);
      await c.page.waitForTimeout(600);
      await c.hover(c.page.getByText(c.m('caseKit.drafts.draftN', { n: 1 })).first()).catch(() => undefined);
    },
  },
};
export default flow;
