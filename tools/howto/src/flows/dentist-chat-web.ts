import { demoPhoto, freshCase, glide, lead, pause, pickFiles } from '../lib-dentist';
import type { WebFlow } from '../web/driver';

/** Chat with the designer on a case in design: type, attach a photo, send. */
const flow: WebFlow = {
  article: 'dentist-chat-web',
  account: 'dentist',
  start: '/app/cases/{id}',
  prepare: async () => {
    const c = await freshCase('IN_DESIGN');
    return { id: c.id, ref: c.reference };
  },
  steps: lead({
    async open(c) {
      const chat = c.page.getByRole('region', { name: c.m('portal.detail.chatLabel') });
      await glide(c, chat, 0.1);
      await c.hover(chat);
    },
    async type(c) {
      const chat = c.page.getByRole('region', { name: c.m('portal.detail.chatLabel') });
      const box = chat.getByRole('textbox', { name: c.m('caseKit.chat.message'), exact: true });
      await c.type(box, 'Please keep the distal margin of 36 just above the gum, and a light contact with 37.');
    },
    async image(c) {
      const photo = await demoPhoto(c, 'Tooth 36 · demo photo');
      const chat = c.page.getByRole('region', { name: c.m('portal.detail.chatLabel') });
      await pickFiles(c, chat.getByRole('button', { name: c.m('caseKit.chat.attachImage') }), [
        { name: 'tooth-36-photo.png', mimeType: 'image/png', buffer: photo },
      ]);
      await pause(600);
    },
    async send(c) {
      const chat = c.page.getByRole('region', { name: c.m('portal.detail.chatLabel') });
      await c.click(chat.getByRole('button', { name: c.m('caseKit.chat.send'), exact: true }));
      await pause(2000);
    },
  }),
};
export default flow;
