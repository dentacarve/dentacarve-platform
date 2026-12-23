import type { WebFlow } from '../web/driver';
import { designerCase, freeOneSlot, resetLocale, scrollTo, settle } from '../lib-designer';

const flow: WebFlow = {
  article: 'designer-queue-overview-web',
  account: 'designer',
  start: '/designer',
  async prepare() {
    await resetLocale();
    const mine = await designerCase('ASSIGNED');
    const open = await designerCase('READY_FOR_ASSIGNMENT');
    // Released in the filters step, so the open case shows "Claim" (auto-assignment fills free slots fast).
    const filler = await designerCase('ASSIGNED');
    await settle();
    return { mine: mine.reference, open: open.reference, filler: filler.id };
  },
  steps: {
    async shift(c) {
      await c.page.getByRole('heading', { name: c.m('designer.queue.title') }).waitFor();
      await c.hover(c.page.getByText(c.m('designer.queue.onShift')).or(c.page.getByText(c.m('designer.queue.offShift'))).first());
    },
    async cards(c) {
      for (const k of ['capacity', 'inQueue', 'atRisk']) {
        await c.hover(c.page.getByText(c.m(`designer.queue.${k}`), { exact: true }).first());
        await c.page.waitForTimeout(900);
      }
    },
    async filters(c) {
      await scrollTo(c, c.page.getByRole('heading', { name: c.m('designer.queue.queueTitle'), exact: true }), 140);
      await freeOneSlot(c.vars.filler!);
      const tier = c.page.locator('#f-tier');
      await c.click(tier);
      await tier.selectOption('STANDARD');
      await c.page.waitForTimeout(900);
      await tier.selectOption('');
      await c.hover(c.page.locator('#f-type'));
      await c.page.waitForTimeout(600);
      const scope = c.page.locator('#f-scope');
      await c.click(scope);
      await scope.selectOption('mine');
      await c.page.waitForTimeout(1200);
      await scope.selectOption('both');
    },
    async columns(c) {
      const head = c.page.getByRole('columnheader');
      for (const k of ['caseId', 'type', 'units', 'tier', 'dueIn', 'status']) {
        await c.hover(head.filter({ hasText: c.m(`designer.common.${k}`) }).first());
        await c.page.waitForTimeout(350);
      }
    },
    async open(c) {
      const mine = c.page.getByRole('row').filter({ hasText: c.vars.mine! });
      await scrollTo(c, mine, 300);
      await c.hover(mine.getByRole('link', { name: c.m('designer.common.open') }));
      await c.page.waitForTimeout(1000);
      const open = c.page.getByRole('row').filter({ hasText: c.vars.open! });
      const claim = open.getByRole('button', { name: c.m('designer.queue.claim') });
      await c.hover((await claim.isVisible().catch(() => false)) ? claim : open.locator('td').last());
    },
    async lists(c) {
      const h = c.page.getByRole('heading', { name: c.m('designer.queue.revisionsTitle') });
      await scrollTo(c, h, 200);
      await c.hover(h);
      await c.page.waitForTimeout(900);
      await c.hover(c.page.getByRole('heading', { name: c.m('designer.queue.qcReturnedTitle') }));
    },
  },
};
export default flow;
