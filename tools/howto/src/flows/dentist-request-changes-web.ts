import { demoPhoto, freshCase, lead, pause, pickFiles, settle, startsWith, voiceNote } from '../lib-dentist';
import type { WebFlow } from '../web/driver';

/** Pin a spot on the model, then send a change request with categories, comment, photo and voice note. */
const flow: WebFlow = {
  article: 'dentist-request-changes-web',
  account: 'dentist',
  start: '/app/cases/{id}/review',
  prepare: async () => {
    const c = await freshCase('PREVIEW_READY');
    return { id: c.id, ref: c.reference };
  },
  steps: lead({
    async pin(c) {
      const canvas = c.page.locator('canvas').first();
      await canvas.waitFor({ timeout: 20_000 });
      await pause(800);
      await c.click(c.page.getByRole('button', { name: c.m('portal.review.addPin') }));
      const box = (await canvas.boundingBox())!;
      // Click on the crown, a little off centre (the distal contact).
      await c.page.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.45, { steps: 20 });
      await pause(200);
      await c.page.mouse.down();
      await c.page.mouse.up();
      await pause(600);
    },
    async 'pin-text'(c) {
      const input = c.page.getByLabel(c.m('portal.review.commentForPin', { n: 1 }));
      await c.type(input, 'Contact with 37 is too tight here');
    },
    async request(c) {
      await c.click(c.page.getByRole('button', { name: startsWith(c.m('portal.review.requestChanges')) }));
      await c.page.getByRole('dialog').waitFor();
    },
    async what(c) {
      const dlg = c.page.getByRole('dialog');
      await c.click(dlg.getByRole('checkbox', { name: c.m('portal.review.categories.CONTACTS') }));
      await pause(300);
      await c.click(dlg.getByRole('checkbox', { name: c.m('portal.review.categories.OCCLUSION') }));
    },
    async comment(c) {
      await c.type(
        c.page.getByRole('dialog').getByLabel(c.m('portal.review.comment'), { exact: true }),
        'Open the distal contact slightly and reduce the distobuccal cusp height.',
      );
    },
    async extras(c) {
      const dlg = c.page.getByRole('dialog');
      const photo = await demoPhoto(c, 'Tooth 36 · bite check');
      await pickFiles(c, dlg.locator('#changes-photos'), [
        { name: 'bite-check-36.png', mimeType: 'image/png', buffer: photo },
      ]);
      await pause(500);
      const voice = await voiceNote(c.locale, 'Please open the contact with 37 a little, and lower the cusp.');
      await pickFiles(c, dlg.getByRole('button', { name: c.m('account.voice.attachAudio') }), [voice]);
      await dlg.getByText(c.m('account.voice.uploaded')).waitFor({ timeout: 20_000 }).catch(() => undefined);
    },
    async send(c) {
      await c.click(c.page.getByRole('dialog').getByRole('button', { name: c.m('portal.review.sendToDesigner') }));
      await settle(c, new RegExp(`/app/cases/${c.vars.id}$`));
      await pause(600);
    },
  }),
};
export default flow;
