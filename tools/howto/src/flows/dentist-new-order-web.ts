import type { Locator } from 'playwright';
import { SCANS, demoPatient, demoPhoto, dropFiles, glide, lead, pause, pickFiles, settle, sideNav, voiceNote } from '../lib-dentist';
import type { WebCtx, WebFlow } from '../web/driver';

/** Pick an option by value, or the first real option if that value is not offered. */
async function choose(c: WebCtx, select: Locator, value: string): Promise<void> {
  if (!(await select.count())) return;
  await c.click(select);
  const values = await select.locator('option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
  await select.selectOption(values.includes(value) ? value : values.find((v) => v) ?? '');
  await pause(350);
}

/** The full new-order wizard: scans, attachments, notes, voice note, case details, review, submit. */
const flow: WebFlow = {
  article: 'dentist-new-order-web',
  account: 'dentist',
  start: '/app',
  prepare: async () => ({ patient: demoPatient() }),
  steps: lead({
    async new(c) {
      await c.click(sideNav(c, '/app/new'));
      await settle(c, /\/app\/new/);
    },
    async drag(c) {
      await dropFiles(c, c.page.locator('[data-testid^="drop-"]').first(), [SCANS.prep, SCANS.opposing, SCANS.bite]);
      await pause(1500);
    },
    async other(c) {
      const zone = c.page.locator('[data-testid^="drop-"]').nth(1);
      await glide(c, zone, 0.35);
      const photo = await demoPhoto(c, 'Tooth 36 · shade photo');
      await pickFiles(c, zone.getByRole('button').first(), [
        { name: 'shade-photo-36.png', mimeType: 'image/png', buffer: photo },
      ]);
      await pause(800);
    },
    async comment(c) {
      const box = c.page.getByRole('textbox', { name: c.m('account.newOrder.commentLabel') });
      await glide(c, box, 0.35);
      await c.type(box, 'Deep distal margin on 36. Please keep a light contact with 37.');
    },
    async voice(c) {
      await c.hover(c.page.getByRole('button', { name: c.m('account.voice.record'), exact: true }));
      await pause(500);
      const voice = await voiceNote(c.locale, 'Crown on 36. Shade A2, please match the neighbouring teeth.');
      await pickFiles(c, c.page.getByRole('button', { name: c.m('account.voice.attachAudio'), exact: true }), [voice]);
      await c.page.getByText(c.m('account.voice.uploaded')).waitFor({ timeout: 20_000 }).catch(() => undefined);
    },
    async 'continue-1'(c) {
      const check = c.page.getByRole('heading', { name: c.m('caseKit.scan.title') });
      await check.waitFor({ timeout: 30_000 });
      await glide(c, check, 0.3);
      await c.hover(check);
      await c.page.getByText(c.m('caseKit.scan.pending')).waitFor({ state: 'hidden', timeout: 30_000 }).catch(() => undefined);
      await pause(800);
      const next = c.page.getByTestId('wizard-next');
      await next.waitFor();
      for (let i = 0; i < 60 && !(await next.isEnabled()); i++) await pause(500);
      await c.click(next);
      await pause(600);
    },
    async type(c) {
      await c.page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
      await pause(500);
      await c.click(c.page.getByTestId('type-CROWN'));
    },
    async teeth(c) {
      const tooth = c.page.getByRole('button', { name: c.m('account.teeth.tooth', { n: 36 }), exact: true });
      await glide(c, c.page.getByRole('heading', { name: c.m('account.newOrder.selectTeeth') }), 0.15);
      await c.click(tooth);
    },
    async rx(c) {
      await glide(c, c.page.locator('#rx-shade, #rx-material').first(), 0.35);
      await choose(c, c.page.locator('select#rx-shade'), 'A2');
      await choose(c, c.page.locator('select#rx-material'), 'ZIRCONIA');
      await choose(c, c.page.locator('select#rx-manufacturingMethod'), 'MILL');
      const notes = c.page.locator('textarea#rx-notes');
      if (await notes.count()) {
        await glide(c, notes, 0.4);
        await c.type(notes, 'Monolithic zirconia, light occlusal contact.');
      }
    },
    async ref(c) {
      const ref = c.page.locator('#patient-ref');
      await glide(c, ref, 0.35);
      await c.type(ref, c.vars.patient!);
    },
    async turnaround(c) {
      const group = c.page.getByRole('radiogroup', { name: new RegExp(c.m('account.newOrder.turnaroundFor', { label: '' }).trim()) });
      await glide(c, group, 0.3);
      await c.hover(group.getByRole('radio').nth(1));
      await pause(500);
      await c.click(group.getByRole('radio').first());
      await pause(600);
      await c.hover(c.page.getByRole('complementary', { name: c.m('account.newOrder.summary') }));
      await pause(600);
      await c.click(c.page.getByTestId('wizard-next'));
      await pause(800);
    },
    async another(c) {
      await c.page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
      await pause(400);
      await c.hover(c.page.getByTestId('add-case'));
    },
    async submit(c) {
      const h = c.page.getByRole('heading', { name: c.m('account.newOrder.reviewTitle') });
      await c.page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
      await pause(500);
      await c.hover(h);
      await pause(600);
      await c.hover(c.page.getByRole('complementary', { name: c.m('account.newOrder.summary') }));
      await pause(500);
      const next = c.page.getByTestId('wizard-next');
      for (let i = 0; i < 40 && !(await next.isEnabled()); i++) await pause(300);
      await c.click(next);
    },
    async done(c) {
      const sent = c.page.getByRole('heading', { name: c.m('account.newOrder.sentTitle') });
      await sent.waitFor({ timeout: 30_000 });
      await c.page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
      await c.hover(sent);
      await pause(1200);
      await c.click(c.page.getByRole('link', { name: c.m('account.newOrder.trackCase') }));
      await settle(c, /\/app\/cases\/[^/]+$/);
    },
  }),
};
export default flow;
