import type { WebFlow } from '../web/driver';
import { designerCase, freeOneSlot, resetLocale, settle } from '../lib-designer';

const flow: WebFlow = {
  article: 'designer-claim-case-web',
  account: 'designer',
  start: '/designer/earnings',
  async prepare() {
    await resetLocale();
    // Made while the demo designer is full, so auto-assignment leaves it in the open queue.
    const open = await designerCase('READY_FOR_ASSIGNMENT');
    // A case of ours that we release before claiming, to free one slot.
    const filler = await designerCase('ASSIGNED');
    await settle();
    return { open: open.reference, filler: filler.id };
  },
  steps: {
    async queue(c) {
      // The demo designer collects every demo case: free one slot before the queue loads.
      await freeOneSlot(c.vars.filler!);
      await c.click(c.page.getByRole('link', { name: c.m('common.navItems./designer'), exact: true }));
      await c.page.getByRole('heading', { name: c.m('designer.queue.title') }).waitFor();
      await c.page.waitForLoadState('networkidle').catch(() => undefined);
    },
    async filter(c) {
      const scope = c.page.locator('#f-scope');
      await c.click(scope);
      await scope.selectOption('unassigned');
      const row = c.page.getByRole('row').filter({ hasText: c.vars.open! });
      await row.waitFor();
      await row.getByRole('button', { name: c.m('designer.queue.claim') }).waitFor({ timeout: 15_000 });
    },
    async claim(c) {
      const row = c.page.getByRole('row').filter({ hasText: c.vars.open! });
      await c.hover(row.getByText(c.vars.open!));
      await c.click(row.getByRole('button', { name: c.m('designer.queue.claim') }));
    },
    async done(c) {
      // The app opens the claimed case by itself (no "Open" click needed).
      await c.page.getByText(c.m('designer.queue.claimed', { reference: c.vars.open! })).waitFor({ timeout: 15_000 }).catch(() => undefined);
      await c.page.waitForURL(/\/designer\/cases\//, { timeout: 20_000 });
      await c.page.getByText(c.m('designer.workbench.identityHidden')).waitFor();
      await c.hover(c.page.getByRole('heading', { level: 1 }).first());
    },
  },
};
export default flow;
