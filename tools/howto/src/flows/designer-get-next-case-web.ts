import type { WebFlow } from '../web/driver';
import { designerCase, freeOneSlot, resetLocale, settle } from '../lib-designer';

const flow: WebFlow = {
  article: 'designer-get-next-case-web',
  account: 'designer',
  start: '/designer/earnings',
  async prepare() {
    await resetLocale();
    // Made while the demo designer is full, so auto-assignment leaves it in the open queue.
    const open = await designerCase('READY_FOR_ASSIGNMENT');
    // A case of ours that we release right before the click, to free one slot.
    const filler = await designerCase('ASSIGNED');
    await settle();
    return { open: open.reference, filler: filler.id };
  },
  steps: {
    async queue(c) {
      await c.click(c.page.getByRole('link', { name: c.m('common.navItems./designer'), exact: true }));
      await c.page.getByRole('heading', { name: c.m('designer.queue.title') }).waitFor();
      await c.page.waitForLoadState('networkidle').catch(() => undefined);
    },
    async next(c) {
      // The demo designer collects every demo case: free one slot right before the click.
      await c.hover(c.page.getByRole('button', { name: c.m('designer.queue.getNext') }));
      await freeOneSlot(c.vars.filler!);
      await c.click(c.page.getByRole('button', { name: c.m('designer.queue.getNext') }));
    },
    async assigned(c) {
      await c.page.waitForURL(/\/designer\/cases\//, { timeout: 20_000 });
      await c.page.getByText(c.m('designer.workbench.identityHidden')).waitFor();
      await c.page.waitForLoadState('networkidle').catch(() => undefined);
      await c.hover(c.page.getByRole('heading', { level: 1 }).first());
    },
  },
};
export default flow;
