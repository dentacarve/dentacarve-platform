import type { AppFlow } from '../app/driver';

const home = (c: Parameters<AppFlow['steps'][string]>[0]) => c.tap(c.m('common.tabs.Home'));

const flow: AppFlow = {
  article: 'dentist-home-app',
  steps: {
    async tabs(c) {
      await home(c);
      await c.sleep(600);
    },
    async send(c) {
      await c.tap(c.m('home.sendCase'));
      await c.sleep(2200);
      await c.tap(c.m('order.header.closeA11y'));
      await c.sleep(800);
    },
    async cases(c) {
      await c.tap(c.m('home.goToCases'));
      await c.sleep(2000);
      await home(c);
    },
    async how(c) {
      await c.scroll('up', 0.5);
      await c.scroll('up', 0.5);
    },
    async scroll(c) {
      await c.scroll('up', 0.5);
      await c.scroll('up', 0.5);
      await c.scroll('up', 0.5);
    },
  },
};
export default flow;
