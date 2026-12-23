/**
 * Phone-app recorder: drives the iOS Simulator with idb and records the screen
 * with `simctl io recordVideo`. The app must be a development build running on
 * Metro, signed in as the demo dentist (dr.demo@dentaforge.local).
 *
 * The language is switched with the dev-only link dentaforge://dev/howto?locale=xx
 * (apps/mobile/src/lib/devHowto.ts), which also hides developer warnings.
 */
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import type { HelpLocale } from '../../../../apps/web/src/content/help/types';
import { ar } from '../../../../apps/mobile/src/i18n/locales/ar';
import { en } from '../../../../apps/mobile/src/i18n/locales/en';
import { fr } from '../../../../apps/mobile/src/i18n/locales/fr';
import { ru } from '../../../../apps/mobile/src/i18n/locales/ru';
import { holdFor, type Marker } from '../assemble';
import { ensureDir, sleep, type Speech } from '../media';

const run = promisify(execFile);
const IDB = process.env.HOWTO_IDB ?? `${process.env.HOME}/Library/Python/3.9/bin/idb`;
export const UDID = process.env.HOWTO_SIM ?? '3AD82F95-5940-4449-A994-0BE4CBF0157B';
const BUNDLE = 'com.dentacarve.app';
/** idb works in points; iPhone 14 Plus is 428 × 926. */
const PT = { w: 428, h: 926 };

const LOCALES = { en, ar, fr, ru } as const;

/** App label in a language, by dotted key (e.g. 'cases.title'), with {{var}} filled in. */
export function appLabel(locale: HelpLocale, key: string, vars: Record<string, string | number> = {}): string {
  let v: unknown = LOCALES[locale];
  for (const k of key.split('.')) v = (v as Record<string, unknown> | undefined)?.[k];
  if (typeof v !== 'string') throw new Error(`No app label ${locale}:${key}`);
  return v.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(vars[k] ?? ''));
}

export interface El {
  label: string;
  type: string;
  value: string | null;
  x: number;
  y: number;
  w: number;
  h: number;
}

async function idb(...args: string[]): Promise<string> {
  const { stdout } = await run(IDB, [...args, '--udid', UDID], { maxBuffer: 16 * 1024 * 1024 });
  return stdout;
}

export async function screenElements(): Promise<El[]> {
  const raw = JSON.parse(await idb('ui', 'describe-all', '--json')) as {
    AXLabel: string | null;
    AXValue: string | null;
    type: string;
    frame: { x: number; y: number; width: number; height: number };
  }[];
  return raw.map((e) => ({
    label: e.AXLabel ?? '',
    value: e.AXValue,
    type: e.type,
    x: e.frame.x,
    y: e.frame.y,
    w: e.frame.width,
    h: e.frame.height,
  }));
}

export type Target = string | RegExp | { x: number; y: number };

const matches = (e: El, t: string | RegExp) =>
  typeof t === 'string' ? e.label === t || e.label.startsWith(t) : t.test(e.label);

/** Find an on-screen element by its label (exact, then prefix, or regex); waits for it. */
export async function find(t: string | RegExp, timeoutMs = 8000): Promise<El> {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const els = (await screenElements()).filter(
      (e) => e.type !== 'Application' && e.y >= 0 && e.y < PT.h && matches(e, t),
    );
    // Prefer an exact label, then the smallest (most specific) element.
    const hit =
      els.find((e) => e.label === t) ?? els.sort((a, b) => a.w * a.h - b.w * b.h)[0];
    if (hit) return hit;
    if (Date.now() > end) throw new Error(`Not on screen: ${String(t)}`);
    await sleep(400);
  }
}

export interface AppCtx {
  locale: HelpLocale;
  vars: Record<string, string>;
  /** App label in the recording language. */
  m: (key: string, vars?: Record<string, string | number>) => string;
  /** Tap an element (by label) or a point (in points); shows a tap ring in the video. */
  tap: (t: Target, opts?: { long?: boolean }) => Promise<void>;
  /** Type into the focused field. */
  type: (text: string) => Promise<void>;
  /** Scroll the content: up = reveal what is further down. */
  scroll: (dir: 'up' | 'down', amount?: number) => Promise<void>;
  /** Wait until something is on screen. */
  waitFor: (t: string | RegExp, timeoutMs?: number) => Promise<El>;
  /** Open a link in the app (deep link path, e.g. 'app/cases/123'). */
  open: (link: string) => Promise<void>;
  find: typeof find;
  press: (key: 'return' | 'delete') => Promise<void>;
  sleep: typeof sleep;
}

export interface AppFlow {
  article: string;
  /** Deep link path opened before recording (default: the Cases tab). May use {vars}. */
  start?: string;
  /** Data the video needs (runs before recording). */
  prepare?: () => Promise<Record<string, string>>;
  steps: Record<string, (c: AppCtx) => Promise<void>>;
}

async function openLink(url: string) {
  await run('xcrun', ['simctl', 'openurl', UDID, url]);
}

/** Put the app in recording mode in `locale` (reloads the JS; RTL may reload twice). */
export async function useLanguage(locale: HelpLocale): Promise<void> {
  await openLink(`dentaforge://dev/howto?locale=${locale}`);
  await sleep(locale === 'ar' ? 11_000 : 7_000);
}

export interface AppRecording {
  file: string;
  markers: Marker[];
  trimStart: number;
  trimEnd: number;
  taps: { at: number; x: number; y: number }[];
}

let lastLocale: HelpLocale | null = null;

export async function recordApp(
  flow: AppFlow,
  locale: HelpLocale,
  stepIds: string[],
  speech: Speech[],
  dir: string,
): Promise<AppRecording> {
  ensureDir(dir);
  const vars = (await flow.prepare?.()) ?? {};
  if (lastLocale !== locale) {
    await useLanguage(locale);
    lastLocale = locale;
  }
  const fill = (s: string) => s.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '');
  // Start screen: the Cases tab (resets any stack), then the flow's own link.
  await openLink('dentaforge://app/cases');
  await sleep(1500);
  if (flow.start) {
    await openLink(`dentaforge://${fill(flow.start)}`);
    await sleep(2500);
  }

  const file = path.join(dir, 'recording.mp4');
  const rec = spawn('xcrun', ['simctl', 'io', UDID, 'recordVideo', '--codec=h264', '--force', file], {
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  // Time zero: when simctl says it is recording.
  const t0 = await new Promise<number>((res, rej) => {
    const timer = setTimeout(() => rej(new Error('recordVideo did not start')), 15_000);
    rec.stderr.on('data', (d: Buffer) => {
      if (/Recording started/i.test(d.toString())) {
        clearTimeout(timer);
        res(Date.now());
      }
    });
  });
  const at = () => Date.now() - t0;
  await sleep(1200);

  const taps: AppRecording['taps'] = [];
  const c = makeAppCtx(locale, vars, (x, y) => taps.push({ at: at(), x: x / PT.w, y: y / PT.h }));

  const markers: Marker[] = [];
  try {
    for (let i = 0; i < stepIds.length; i++) {
      markers.push({ index: i, at: at() });
      const action = flow.steps[stepIds[i]!];
      const began = Date.now();
      if (action) await action(c);
      await sleep(holdFor(speech[i]!, Date.now() - began));
    }
    await sleep(600);
  } finally {
    rec.kill('SIGINT');
    await new Promise((r) => rec.on('close', r));
  }
  const trimEnd = at();
  return { file, markers, trimStart: Math.max(0, markers[0]!.at - 500), trimEnd, taps };
}


/** The flow helpers without recording (also used for the team manuals' screenshots). */
export function makeAppCtx(
  locale: HelpLocale,
  vars: Record<string, string>,
  onTap?: (x: number, y: number) => void,
): AppCtx {
  const fill = (s: string) => s.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '');
  return {
    locale,
    vars,
    m: (k, v) => appLabel(locale, k, v),
    find,
    sleep,
    async tap(t, opts = {}) {
      const p =
        typeof t === 'object' && !(t instanceof RegExp)
          ? t
          : await find(t).then((e) => ({ x: e.x + e.w / 2, y: e.y + e.h / 2 }));
      onTap?.(p.x, p.y);
      await idb('ui', 'tap', String(Math.round(p.x)), String(Math.round(p.y)), ...(opts.long ? ['--duration', '0.8'] : []));
      await sleep(450);
    },
    async type(text) {
      await idb('ui', 'text', text);
      await sleep(300);
    },
    async press(key) {
      await idb('ui', 'key', key === 'return' ? '40' : '42');
      await sleep(250);
    },
    async scroll(dir, amount = 0.45) {
      const x = PT.w / 2;
      const a = PT.h * 0.7;
      const b = a - PT.h * amount;
      const [y1, y2] = dir === 'up' ? [a, b] : [b, a];
      await idb('ui', 'swipe', String(x), String(Math.round(y1)), String(x), String(Math.round(y2)), '--duration', '0.5');
      // Let the scroll settle: taps during momentum land on the wrong thing.
      await sleep(1600);
    },
    waitFor: (t, ms) => find(t, ms ?? 10_000),
    async open(link) {
      await openLink(`dentaforge://${fill(link)}`);
      await sleep(1800);
    },
  };
}

export { BUNDLE, PT };
