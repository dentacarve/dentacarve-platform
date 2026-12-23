import { SCANS, dropFiles, glide, lead, pause, settle } from '../lib-dentist';
import type { WebFlow } from '../web/driver';

/** The automatic scan check on a new order: wait, read the verdict and issues, check again. */
const flow: WebFlow = {
  article: 'dentist-scan-check-web',
  account: 'dentist',
  start: '/app/new',
  steps: lead({
    async wait(c) {
      await settle(c);
      await dropFiles(c, c.page.locator('[data-testid^="drop-"]').first(), [SCANS.prep, SCANS.opposing]);
      const check = c.page.getByRole('heading', { name: c.m('caseKit.scan.title') });
      await check.waitFor({ timeout: 30_000 });
      await glide(c, check, 0.25);
      await c.hover(check);
    },
    async read(c) {
      await c.page.getByText(c.m('caseKit.scan.pending')).waitFor({ state: 'hidden', timeout: 30_000 }).catch(() => undefined);
      const verdict = c.page
        .getByText(c.m('caseKit.scan.verdict.OK'))
        .or(c.page.getByText(c.m('caseKit.scan.verdict.WARN')))
        .or(c.page.getByText(c.m('caseKit.scan.verdict.BLOCK')))
        .first();
      await verdict.waitFor({ timeout: 30_000 });
      await c.hover(verdict);
    },
    async issues(c) {
      const check = c.page.getByRole('heading', { name: c.m('caseKit.scan.title') });
      const card = c.page.locator('div').filter({ has: check }).last();
      const files = card.getByText(/\.stl/i);
      const n = await files.count();
      for (let i = 0; i < Math.min(n, 3); i++) {
        await c.hover(files.nth(i));
        await pause(700);
      }
    },
    async again(c) {
      await c.click(c.page.getByRole('button', { name: c.m('caseKit.scan.checkAgain') }));
      await pause(1500);
    },
  }),
};
export default flow;
