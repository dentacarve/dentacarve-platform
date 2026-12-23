import type { AppFlow } from '../app/driver';
import { appFlow, back, caseCard, tab, tpl } from '../lib-app';

const flow: AppFlow = appFlow({
  article: 'dentist-case-list-app',
  start: 'app/account',
  steps: {
    async open(c) {
      await c.sleep(800);
      await tab(c, 'Cases');
      await c.waitFor(c.m('cases.list.title'));
    },
    async stats(c) {
      await c.sleep(500);
    },
    async filter(c) {
      await c.tap(tpl(c, 'cases.list.filterReview', { anchor: 'full' }));
      await c.sleep(1500);
      await c.tap(c.m('cases.list.filterDone'));
      await c.sleep(1500);
      await c.tap(tpl(c, 'cases.list.filterActive', { anchor: 'full' }));
    },
    async callout(c) {
      // The callout ("N designs waiting for your approval") lists the cases that need you.
      await c.tap(approve(c));
      await c.sleep(1200);
    },
    async 'open-case'(c) {
      await c.tap(caseCard(c, 'PREVIEW_READY'));
      await c.sleep(2200);
    },
    async refresh(c) {
      await back(c);
      await c.sleep(900);
      await c.scroll('down', 0.35);
      await c.sleep(1200);
    },
  },
});

const approve = (c: Parameters<AppFlow['steps'][string]>[0]) =>
  new RegExp(`${tpl(c, 'cases.callouts.approveOne', { anchor: 'none' }).source}|${tpl(c, 'cases.callouts.approveMany', { anchor: 'none' }).source}`);

export default flow;
