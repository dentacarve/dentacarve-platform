import { api, cancelButton, glide, lead, pause, settle, sideNav, takeDevCode } from '../lib-dentist';
import { sleep } from '../media';
import type { WebFlow } from '../web/driver';

interface Me {
  identifiers: { type: string; value: string }[];
}
interface Challenge {
  newChallenge: { challengeId: string; devCode?: string };
  currentChallenge: { challengeId: string; devCode?: string };
}

/** Put the demo phone number back (codes can be asked for once every 30 s, so retry). */
async function restorePhone(phone: string): Promise<void> {
  for (let i = 0; i < 12; i++) {
    try {
      const ch = await api<Challenge>('POST', '/me/identifiers', {
        body: { type: 'PHONE', identifier: phone, countryCode: 'IN' },
      });
      await api('POST', '/me/identifiers/verify', {
        body: {
          newChallengeId: ch.newChallenge.challengeId,
          newCode: ch.newChallenge.devCode,
          currentChallengeId: ch.currentChallenge.challengeId,
          currentCode: ch.currentChallenge.devCode,
        },
      });
      return;
    } catch (e) {
      if (i === 11) throw e;
      await sleep(5000);
    }
  }
}

let restoring: Promise<void> | null = null;

/**
 * Change the sign-in phone (to a demo number, then put back through the API),
 * and show "Sign out of all devices". The sign-out itself is cancelled: it
 * would end the shared demo sessions every other recording uses.
 */
const flow: WebFlow = {
  article: 'dentist-sign-in-methods-web',
  account: 'dentist',
  start: '/app',
  prepare: async () => {
    const me = await api<Me>('GET', '/me');
    return { phone: me.identifiers.find((i) => i.type === 'PHONE')?.value ?? '+919876543210' };
  },
  steps: lead({
    async open(c) {
      await c.click(sideNav(c, '/app/account'));
      await settle(c, /\/app\/account/);
      const h = c.page.getByRole('heading', { name: c.m('account.account.signInMethods') });
      await glide(c, h, 0.2);
      await c.hover(h);
    },
    async change(c) {
      await c.click(c.page.getByRole('button', { name: c.m('account.account.change'), exact: true }).first());
      await c.page.getByRole('dialog').waitFor();
    },
    async new(c) {
      const dlg = c.page.getByRole('dialog');
      await c.type(dlg.getByRole('textbox').last(), '98765 12345');
      await c.click(dlg.getByRole('button', { name: c.m('account.account.sendCodes') }));
      await dlg.locator('#code-new').waitFor({ timeout: 20_000 });
    },
    async codes(c) {
      const dlg = c.page.getByRole('dialog');
      const newCode = await takeDevCode(c, dlg.locator('div:has(> #code-new)'));
      const curCode = await takeDevCode(c, dlg.locator('div:has(> #code-current)'));
      await c.type(dlg.locator('#code-new'), newCode);
      await c.type(dlg.locator('#code-current'), curCode);
      await c.click(dlg.getByRole('button', { name: c.m('account.account.verifySave') }));
      await c.page.getByText(c.m('account.account.phoneUpdated')).first().waitFor({ timeout: 15_000 }).catch(() => undefined);
      restoring = restorePhone(c.vars.phone!);
    },
    async 'signout-all'(c) {
      const btn = c.page.getByRole('button', { name: c.m('account.account.signOutAll') });
      await glide(c, btn, 0.4);
      await c.click(btn);
      const dlg = c.page.getByRole('dialog');
      await dlg.waitFor();
      await c.hover(dlg.getByRole('button', { name: c.m('account.account.signOutEverywhere') }));
      await pause(1800);
      await c.click(cancelButton(c, dlg));
      await restoring;
    },
  }),
};
export default flow;
