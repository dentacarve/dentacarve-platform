import { clinicCases, glide, lead, pause, releasedCase } from '../lib-dentist';
import type { WebFlow } from '../web/driver';

/** Final files on a released case: download all, or one file. */
const flow: WebFlow = {
  article: 'dentist-download-files-web',
  account: 'dentist',
  start: '/app/cases/{id}',
  prepare: async () => {
    // Reuse a released demo case if there is one; otherwise make one.
    const done = (await clinicCases()).find((x) => x.status === 'FILES_RELEASED' && x.reference.startsWith('DF-'));
    const c = done ?? (await releasedCase());
    return { id: c.id, ref: c.reference };
  },
  steps: lead({
    async open(c) {
      const h = c.page.getByRole('heading', { name: c.m('portal.detail.finalFiles') });
      await h.waitFor({ timeout: 20_000 });
      await pause(400);
      await glide(c, h, 0.25);
      await c.hover(h);
    },
    async all(c) {
      await c.click(c.page.getByRole('button', { name: c.m('portal.detail.downloadAll') }));
      await pause(1200);
    },
    async one(c) {
      const card = c.page.locator('#files');
      await c.click(card.getByRole('listitem').first().getByRole('button'));
      await pause(800);
    },
  }),
};
export default flow;
