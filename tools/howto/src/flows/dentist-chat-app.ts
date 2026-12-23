import type { AppFlow } from '../app/driver';
import { appFlow, ensureStart, pickFromPhotos, starts } from '../lib-app';
import { freshCase } from '../lib-dentist';

const TEXT: Record<string, string> = {
  en: 'Please keep the margin on 36 just above the gum. Photo attached.',
  ar: 'من فضلك اجعل الحافة على السن 36 فوق اللثة قليلاً. الصورة مرفقة.',
  fr: 'Merci de garder la limite sur la 36 juste au-dessus de la gencive. Photo jointe.',
  ru: 'Пожалуйста, оставьте край на 36 чуть выше десны. Фото во вложении.',
};

const flow: AppFlow = appFlow({
  article: 'dentist-chat-app',
  start: 'app/cases/{id}',
  prepare: async () => {
    const c = await freshCase('IN_DESIGN');
    return { id: c.id, ref: c.reference };
  },
  steps: {
    async open(c) {
      await ensureStart(c, c.m('cases.detail.chat'), 'app/cases/{id}');
      await c.waitFor(c.m('cases.detail.chat'));
      await c.sleep(700);
      await c.tap(c.m('cases.detail.chat'));
      await c.waitFor(c.m('chat.attachImage'));
    },
    async type(c) {
      await c.tap(starts(c, 'chat.message'));
      await c.sleep(500);
      await c.type(TEXT[c.locale] ?? TEXT.en!);
    },
    async image(c) {
      await c.tap(c.m('chat.attachImage'));
      // The newest photo is the drawn demo photo.
      await pickFromPhotos(c, [0]);
      await c.waitFor(/\.(jpe?g|png|heic)/i, 8000);
    },
    async voice(c) {
      // Shows the voice-note recorder. (The simulator has no microphone access, so we don't record.)
      await c.tap(c.m('chat.voiceNote'));
      await c.sleep(1200);
    },
    async send(c) {
      await c.tap(c.m('chat.send'));
      await c.sleep(3000);
    },
  },
});
export default flow;
