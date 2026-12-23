/**
 * Recording + captions + voice → one MP4:
 *   [title card + summary voice] [recording with step captions + step voices] [end card + outro voice]
 */
import path from 'node:path';
import type { HelpLocale } from '../../../apps/web/src/content/help/types';
import { background, caption, endCard, titleCard, type Kind } from './cards';
import { CANVAS, PHONE_VIEW, STEP_GAP_MS, WEB_VIEW } from './config';
import { durationMs, ensureDir, ffmpeg, type Speech } from './media';
import { phoneW, phoneX, tapMark } from './cards';

export interface Marker {
  /** Step index (0-based) in the article. */
  index: number;
  /** ms from the start of the recording file. */
  at: number;
}

export interface AssembleInput {
  locale: HelpLocale;
  kind: Kind;
  title: string;
  kicker: string;
  summary: string;
  badges: string[];
  outro: string;
  steps: { say: string; speech: Speech }[];
  intro: Speech;
  outroSpeech: Speech;
  recording: string;
  markers: Marker[];
  /** ms in the recording where the video should start / end. */
  trimStart: number;
  trimEnd: number;
  out: string;
  workDir: string;
  /** Phone taps to mark (ms in the recording; x/y as 0–1 of the screen). */
  taps?: { at: number; x: number; y: number }[];
}

const FPS = 30;
const enc = ['-c:v', 'libx264', '-preset', 'medium', '-crf', '21', '-pix_fmt', 'yuv420p', '-r', String(FPS)];

async function still(png: string, ms: number, out: string): Promise<string> {
  await ffmpeg([
    '-loop', '1', '-t', (ms / 1000).toFixed(3), '-i', png,
    '-vf', `scale=${CANVAS.w}:${CANVAS.h},format=yuv420p,fade=t=in:st=0:d=0.35,fade=t=out:st=${(ms / 1000 - 0.35).toFixed(3)}:d=0.35`,
    ...enc, '-an', out,
  ]);
  return out;
}

export async function assemble(a: AssembleInput): Promise<string> {
  const dir = ensureDir(a.workDir);
  const introMs = Math.max(3200, a.intro.ms + 900);
  const outroMs = Math.max(3000, a.outroSpeech.ms + 900);

  const introPng = await titleCard(
    { locale: a.locale, kicker: a.kicker, title: a.title, summary: a.summary, badges: a.badges },
    path.join(dir, 'intro.png'),
  );
  const outroPng = await endCard(a.locale, a.outro, path.join(dir, 'outro.png'));
  const bgPng = await background(a.kind, path.join(dir, `bg-${a.kind}.png`));

  // Captions: each from its marker to the next marker (last one to the end).
  const mainMs = a.trimEnd - a.trimStart;
  const caps: { png: string; from: number; to: number }[] = [];
  for (let i = 0; i < a.markers.length; i++) {
    const m = a.markers[i]!;
    const from = Math.max(0, m.at - a.trimStart);
    const to = i + 1 < a.markers.length ? a.markers[i + 1]!.at - a.trimStart : mainMs;
    const png = await caption(
      {
        locale: a.locale,
        kind: a.kind,
        n: m.index + 1,
        total: a.steps.length,
        text: a.steps[m.index]!.say,
        title: a.title,
      },
      path.join(dir, `cap-${m.index}.png`),
    );
    caps.push({ png, from, to });
  }

  // Main segment: background + scaled recording + timed caption overlays.
  const view =
    a.kind === 'web'
      ? { w: WEB_VIEW.w, h: WEB_VIEW.h, x: WEB_VIEW.x, y: WEB_VIEW.y }
      : { w: phoneW(), h: PHONE_VIEW.h, x: phoneX(), y: PHONE_VIEW.y };
  // Tap rings: shown for a moment where the finger touched.
  for (const [i, t] of (a.taps ?? []).entries()) {
    const from = t.at - a.trimStart;
    if (from < 0 || from > mainMs) continue;
    const png = await tapMark(view.x + t.x * view.w, view.y + t.y * view.h, path.join(dir, `tap-${i}.png`));
    caps.push({ png, from, to: from + 450 });
  }
  const inputs = ['-loop', '1', '-i', bgPng];
  inputs.push('-ss', (a.trimStart / 1000).toFixed(3), '-t', (mainMs / 1000).toFixed(3), '-i', a.recording);
  for (const c of caps) inputs.push('-loop', '1', '-i', c.png);
  const f: string[] = [
    `[1:v]fps=${FPS},scale=${view.w}:${view.h}:flags=lanczos,setsar=1[rec]`,
    `[0:v][rec]overlay=${view.x}:${view.y}:shortest=1[v0]`,
  ];
  caps.forEach((c, i) => {
    f.push(
      `[v${i}][${i + 2}:v]overlay=0:0:shortest=1:enable='between(t,${(c.from / 1000).toFixed(3)},${(c.to / 1000).toFixed(3)})'[v${i + 1}]`,
    );
  });
  const main = path.join(dir, 'main.mp4');
  await ffmpeg([
    ...inputs,
    '-filter_complex', f.join(';'),
    '-map', `[v${caps.length}]`,
    '-t', (mainMs / 1000).toFixed(3),
    ...enc, '-an', main,
  ]);

  const intro = await still(introPng, introMs, path.join(dir, 'intro.mp4'));
  const outro = await still(outroPng, outroMs, path.join(dir, 'outro.mp4'));
  const realMain = await durationMs(main);

  // Voice track: intro, each step at its marker, outro.
  const clips: { file: string; at: number }[] = [{ file: a.intro.file, at: 500 }];
  for (const m of a.markers)
    clips.push({ file: a.steps[m.index]!.speech.file, at: introMs + Math.max(0, m.at - a.trimStart) + 250 });
  clips.push({ file: a.outroSpeech.file, at: introMs + realMain + 450 });
  const total = introMs + realMain + outroMs;
  const aIn: string[] = [];
  const af: string[] = [];
  clips.forEach((c, i) => {
    aIn.push('-i', c.file);
    af.push(`[${i}:a]adelay=${c.at}|${c.at},aresample=48000[a${i}]`);
  });
  af.push(
    `${clips.map((_, i) => `[a${i}]`).join('')}amix=inputs=${clips.length}:normalize=0:dropout_transition=0,apad,atrim=0:${(total / 1000).toFixed(3)},loudnorm=I=-16:TP=-1.5:LRA=11[aout]`,
  );
  const voice = path.join(dir, 'voice.m4a');
  await ffmpeg([...aIn, '-filter_complex', af.join(';'), '-map', '[aout]', '-c:a', 'aac', '-b:a', '160k', voice]);

  // Join video parts and add the voice.
  ensureDir(path.dirname(a.out));
  await ffmpeg([
    '-i', intro, '-i', main, '-i', outro, '-i', voice,
    '-filter_complex', '[0:v][1:v][2:v]concat=n=3:v=1:a=0[v]',
    '-map', '[v]', '-map', '3:a',
    ...enc, '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', a.out,
  ]);
  return a.out;
}

/** Hold time for a step: the voice plus a short pause. */
export const holdFor = (s: Speech, actionMs = 0) => Math.max(s.ms + STEP_GAP_MS - actionMs, 400);
