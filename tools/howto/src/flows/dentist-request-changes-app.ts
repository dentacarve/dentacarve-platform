import type { AppFlow } from '../app/driver';
import { appFlow, ensureStart, pickFromPhotos, starts, tapUntil, tpl } from '../lib-app';
import { freshCase } from '../lib-dentist';

const COMMENT: Record<string, string> = {
  en: 'Please open the distal contact a little and lower the margin by 0.2 mm.',
  ar: 'من فضلك افتح نقطة التماس البعيدة قليلاً واخفض الحافة 0.2 مم.',
  fr: 'Merci d’ouvrir un peu le contact distal et de baisser la limite de 0,2 mm.',
  ru: 'Пожалуйста, немного откройте дистальный контакт и опустите край на 0,2 мм.',
};

const flow: AppFlow = appFlow({
  article: 'dentist-request-changes-app',
  start: 'app/cases/{id}/preview',
  prepare: async () => {
    const c = await freshCase('PREVIEW_READY');
    return { id: c.id, ref: c.reference };
  },
  steps: {
    async open(c) {
      await ensureStart(c, starts(c, 'cases.preview.requestChanges'), 'app/cases/{id}/preview');
      await c.waitFor(starts(c, 'cases.preview.requestChanges'), 15_000);
      await c.sleep(1200);
      await tapUntil(c, starts(c, 'cases.preview.requestChanges'), c.m('cases.request.send'));
    },
    async what(c) {
      await c.tap(c.m('cases.qcReason.MARGIN'));
      await c.sleep(700);
      await c.tap(c.m('cases.qcReason.CONTACTS'));
      await c.sleep(500);
    },
    async comment(c) {
      await c.tap(c.m('cases.request.placeholder'));
      await c.sleep(500);
      await c.type(COMMENT[c.locale] ?? COMMENT.en!);
    },
    async photos(c) {
      await c.tap(c.m('cases.request.addPhotos'));
      // The newest photo is the drawn demo photo.
      await pickFromPhotos(c, [0]);
      await c.waitFor(tpl(c, 'cases.request.removeA11y'), 6000);
    },
    async voice(c) {
      // The voice-note recorder sits under "Voice note (optional)". (No microphone on
      // the simulator, so nothing is recorded.)
      await c.sleep(600);
    },
    async send(c) {
      await c.tap(c.m('cases.request.send'));
      await c.sleep(3500);
    },
  },
});
export default flow;
