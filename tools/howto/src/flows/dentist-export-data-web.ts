import { glide, lead, pause, settle, sideNav } from '../lib-dentist';
import type { WebFlow } from '../web/driver';

/** Account → Your data → Export my data → Download ZIP. */
const flow: WebFlow = {
  article: 'dentist-export-data-web',
  account: 'dentist',
  start: '/app',
  steps: lead({
    async open(c) {
      await c.click(sideNav(c, '/app/account'));
      await settle(c, /\/app\/account/);
      const h = c.page.getByRole('heading', { name: c.m('account.account.yourData') });
      await glide(c, h, 0.25);
      await c.hover(h);
    },
    async export(c) {
      await c.click(c.page.getByRole('button', { name: c.m('account.account.exportData') }));
    },
    async wait(c) {
      await c.hover(c.page.getByText(c.m('account.account.preparingYourExport')).or(c.page.getByText(c.m('account.account.preparingExport'))).first()).catch(() => undefined);
      await c.page
        .getByRole('button', { name: c.m('account.account.downloadZip') })
        .or(c.page.getByRole('link', { name: c.m('account.account.downloadZip') }))
        .first()
        .waitFor({ timeout: 90_000 });
    },
    async download(c) {
      await c.click(
        c.page
          .getByRole('button', { name: c.m('account.account.downloadZip') })
          .or(c.page.getByRole('link', { name: c.m('account.account.downloadZip') }))
          .first(),
      );
      await pause(1000);
    },
  }),
};
export default flow;
