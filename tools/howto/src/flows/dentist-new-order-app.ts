import { screenElements, type AppFlow } from '../app/driver';
import { appFlow, ci, pickFromFiles, scrollTo, starts, tab, tapUntil, tpl, type Ctx } from '../lib-app';
import { demoPatient } from '../lib-dentist';

/**
 * Scans and the photo come from Files → On My iPhone → "DentaForge samples"
 * (the fixture STLs and a drawn demo photo; no patient data). Grid slots:
 * 0 demo photo, 1 bite, 2 opposing, 3 prep. Voice notes are not recorded: the
 * simulator has no microphone access.
 */

const COMMENT: Record<string, string> = {
  en: 'Tight contact with 37, please. Shade A2.',
  ar: 'تماس محكم مع السن 37 من فضلك. اللون A2.',
  fr: 'Contact serré avec la 37, s’il vous plaît. Teinte A2.',
  ru: 'Плотный контакт с 37, пожалуйста. Цвет A2.',
};

/** The n-th "Add" button (0 = scan files, 1 = other attachments). */
async function addButton(c: Ctx, n: number) {
  const add = c.m('order.upload.add');
  const btns = (await screenElements()).filter((e) => e.label === add).sort((a, b) => a.y - b.y);
  const b = btns[n];
  if (!b) throw new Error(`No "${add}" button #${n}`);
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
}

/** A radio (case type, rx option…) by its position in reading order under `belowY`. */
async function radios(belowY: number) {
  return (await screenElements())
    .filter((e) => /^radio button/.test(e.value ?? '') && e.y > belowY && e.y < 800)
    .sort((a, b) => a.y - b.y || a.x - b.x);
}

const flow: AppFlow = appFlow({
  article: 'dentist-new-order-app',
  prepare: async () => ({ patient: demoPatient() }),
  steps: {
    async new(c) {
      await c.sleep(600);
      await tab(c, 'New');
      await c.waitFor(c.m('order.titles.upload'), 10_000);
      await c.sleep(600);
    },
    async 'add-scan'(c) {
      await c.tap(await addButton(c, 0));
      await pickFromFiles(c, [1, 2, 3]);
      await c.waitFor(tpl(c, 'order.upload.removeA11y'), 10_000);
      await c.sleep(1500);
    },
    async 'add-other'(c) {
      await scrollTo(c, c.m('order.upload.commentLabel'), { at: 560 });
      await c.tap(await addButton(c, 1));
      await pickFromFiles(c, [0]);
      await c.waitFor(/demo-photo/, 10_000);
      await c.sleep(800);
    },
    async comment(c) {
      await scrollTo(c, c.m('order.upload.commentPlaceholder'), { at: 380 });
      await c.sleep(500);
      const text = COMMENT[c.locale] ?? COMMENT.en!;
      const area = async () => (await screenElements()).find((e) => e.type === 'TextArea');
      // Make sure the field has focus before typing: stray keys reach the dev menu.
      for (let i = 0; i < 3; i++) {
        const a = await area();
        if (!a) throw new Error('No comment field');
        await c.tap({ x: a.x + a.w / 2, y: a.y + a.h / 2 });
        await c.sleep(1500);
        await c.type(text.slice(0, 1));
        await c.sleep(600);
        if ((await area())?.value === text.slice(0, 1)) break;
        if (i === 2) throw new Error('Comment field did not take focus');
      }
      await c.type(text.slice(1));
      await c.sleep(600);
    },
    async voice(c) {
      // "Record a voice note" (not recorded here: no microphone on the simulator).
      await scrollTo(c, c.m('order.voice.record'), { at: 420 });
      await c.sleep(600);
    },
    async 'continue-1'(c) {
      await scrollTo(c, c.m('order.scanCheck.title'), { at: 200, bottom: 400 });
      // Wait for the verdict (not "Checking").
      const verdicts = ['OK', 'WARN', 'BLOCK'].map((k) => c.m(`order.scanCheck.verdict.${k}`));
      await c.waitFor(new RegExp(`^(${verdicts.join('|')})$`), 60_000);
      await c.sleep(1500);
      await tapUntil(c, c.m('order.buttons.continue'), c.m('order.titles.details'), { wait: 8000 });
      await c.sleep(600);
      // The next step keeps the previous scroll position: go back to the top.
      await scrollTo(c, c.m('order.details.whatDesigning'), { at: 230, top: 200, bottom: 300 });
    },
    async type(c) {
      const top = (await scrollTo(c, c.m('order.details.whatDesigning'), { at: 230, top: 200, bottom: 300 })).y;
      const first = (await radios(top))[0]!; // Crown
      await c.tap({ x: first.x + first.w / 2, y: first.y + first.h / 2 });
      await c.sleep(1000);
    },
    async teeth(c) {
      const tooth = c.m('order.tooth.a11y', { fdi: 36 });
      await scrollTo(c, tooth, { at: 450 });
      await c.sleep(800);
      for (let i = 0; i < 3; i++) {
        const t = (await screenElements()).find((e) => e.label === tooth)!;
        if (/, checked$/.test(t.value ?? '')) break;
        await c.tap({ x: t.x + t.w / 2, y: t.y + t.h / 2 });
        await c.sleep(1500);
      }
      await c.sleep(600);
    },
    async rx(c) {
      await scrollTo(c, ci(c, 'order.details.prescription'), { at: 170, bottom: 260 }).catch(() => null);
      await c.sleep(600);
      // Material and shade have defaults (Zirconia, A2); choose how it is made: the first option.
      const heads = (await screenElements()).filter((e) => e.type === 'StaticText' && /\*$/.test(e.label) && e.y > 150);
      const method = heads[1];
      if (method) {
        const opts = (await radios(method.y)).filter((e) => e.y < method.y + 60);
        if (opts[0]) await c.tap({ x: opts[0].x + opts[0].w / 2, y: opts[0].y + opts[0].h / 2 });
      }
      await c.sleep(1000);
    },
    async ref(c) {
      await scrollTo(c, c.m('order.details.patientRef'), { at: 420 });
      const field = async () => {
        const els = await screenElements();
        const label = els.find((e) => e.label === c.m('order.details.patientRef'));
        return label && els.find((e) => e.type === 'TextField' && e.y > label.y && e.y < label.y + 80);
      };
      const text = c.vars.patient!;
      for (let i = 0; i < 3; i++) {
        const f = await field();
        if (!f) throw new Error('No patient reference field');
        await c.tap({ x: f.x + f.w / 2, y: f.y + f.h / 2 });
        await c.sleep(1500);
        await c.type(text.slice(0, 1));
        await c.sleep(600);
        if ((await field())?.value === text.slice(0, 1)) break;
        if (i === 2) throw new Error('Patient reference field did not take focus');
      }
      await c.type(text.slice(1));
      await c.sleep(600);
    },
    async turnaround(c) {
      const std = starts(c, 'cases.tier.STANDARD');
      await scrollTo(c, std, { at: 420 });
      await c.tap(std);
      await c.sleep(1200);
      await tapUntil(c, c.m('order.buttons.continue'), c.m('order.titles.review'), { wait: 8000 });
    },
    async review(c) {
      await c.sleep(1200);
      await c.scroll('up', 0.4);
      await c.sleep(600);
    },
    async submit(c) {
      await tapUntil(c, c.m('order.buttons.submit'), tpl(c, 'order.done.title'), { wait: 15_000 });
      await c.sleep(800);
    },
    async track(c) {
      await tapUntil(c, c.m('order.done.track'), c.m('cases.detail.factTurnaround'), { wait: 10_000 });
      await c.sleep(1500);
    },
  },
});
export default flow;
