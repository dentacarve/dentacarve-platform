/**
 * Team manuals, phone part: walks the iOS app on the simulator (demo dentist,
 * English), saves a screenshot of every screen and the position of every
 * button and field on it. Reuses the how-to video flows to reach screens.
 *
 *   pnpm --filter @dd/howto manual:app [run-name…]
 *
 * Output: tools/howto/.work/manual/dentist/app-<id>.jpg + screens-app.json
 */
import { execFile, execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { makeAppCtx, PT, screenElements, UDID, useLanguage, type AppCtx, type AppFlow, type El } from '../app/driver';
import { ensureDir, sleep } from '../media';
import { openLink, rawFind, rawTap, signInDemoRaw, signOutRaw } from '../lib-app';
import { OUT } from './capture-web';
import type { CapturedScreen, Cta } from './types';

const run = promisify(execFile);
const FLOWS = path.join(path.dirname(new URL(import.meta.url).pathname), '../flows');
/** Saved screenshots are half the simulator's pixels: 1 point = 1.5 px. */
const SCALE = 1.5;

const caseId = (ref: string) =>
  execFileSync('psql', ['-d', 'dentacarve_dev', '-Atc', `select id from "Case" where reference='${ref}'`])
    .toString()
    .trim();

interface Shot {
  shot: string;
  section: string;
  title: string;
  /** Extra screenshots further down the same screen. */
  pages?: number;
  /** Number the bottom tab bar too (Home only: it is the same everywhere). */
  tabs?: boolean;
}
type Step = string | ((c: AppCtx) => Promise<void>) | Shot;
interface Run {
  name: string;
  /** How-to video flow whose steps (by id) are used. */
  flow?: string;
  /** Deep link opened first (after the Cases tab, which resets the screens). */
  link?: string;
  steps: Step[];
  /** Capture the screen that is open now (no navigation first). */
  here?: boolean;
}

const tapText = (t: string | RegExp) => async (c: AppCtx) => {
  await c.tap(t);
  await c.sleep(1800);
};
const tabBar = (name: string) => async (c: AppCtx) => {
  const el = (await screenElements()).filter((e) => e.label === name && e.y > 800).sort((a, b) => b.y - a.y)[0];
  if (!el) throw new Error(`No tab ${name}`);
  await c.tap({ x: el.x + el.w / 2, y: el.y + el.h / 2 });
  await c.sleep(1800);
};
const back = async (c: AppCtx) => {
  await c.tap(c.m('common.actions.back'));
  await c.sleep(1200);
};

const RUNS: Run[] = [
  {
    name: 'home',
    steps: [tabBar('Home'), { shot: 'home', section: 'Getting around', title: 'Home', pages: 2, tabs: true }],
  },
  {
    name: 'cases',
    link: 'app/cases',
    steps: [{ shot: 'cases', section: 'Your cases', title: 'Cases list', pages: 1 }],
  },
  ...(
    [
      ['DC-10169', 'case-draft', 'Your cases', 'Case: draft (not sent yet)', 1],
      ['DC-10174', 'case-in-design', 'Your cases', 'Case: in design', 2],
      ['DC-10128', 'case-on-hold', 'Your cases', 'Case: designer needs information', 2],
      ['DC-10173', 'case-preview', 'Checking and approving', 'Case: design ready to check', 1],
      ['DC-10139', 'case-revision', 'Your cases', 'Case: changes requested', 1],
      ['DC-10161', 'case-files', 'Downloading files', 'Case: paid, files ready', 2],
      ['DC-10127', 'case-cancelled', 'Your cases', 'Case: cancelled', 0],
    ] as const
  ).map(([ref, shot, section, title, pages]) => ({
    name: shot,
    link: `app/cases/${caseId(ref)}`,
    steps: [async (c: AppCtx) => void (await c.sleep(1500)), { shot, section, title, pages }] as Step[],
  })),
  {
    name: 'chat',
    link: `app/cases/${caseId('DC-10174')}`,
    steps: [tapText(/^Chat with (your )?designer/i), { shot: 'chat', section: 'Your cases', title: 'Chat with your designer' }],
  },
  {
    name: 'review',
    flow: 'dentist-review-3d-app',
    steps: ['open', { shot: 'preview', section: 'Checking and approving', title: '3D design check' }],
  },
  {
    name: 'request-changes',
    flow: 'dentist-request-changes-app',
    steps: ['open', { shot: 'request-changes', section: 'Checking and approving', title: 'Ask for changes', pages: 1 }],
  },
  {
    name: 'approve',
    flow: 'dentist-approve-pay-app',
    steps: ['approve', { shot: 'payment', section: 'Paying', title: 'Approve and pay', pages: 1 }],
  },
  {
    name: 'new-order',
    flow: 'dentist-new-order-app',
    steps: [
      'new',
      { shot: 'new-upload', section: 'Ordering a design', title: 'New order, step 1: scans', pages: 1 },
      'add-scan',
      'add-other',
      { shot: 'new-upload-filled', section: 'Ordering a design', title: 'New order, step 1: scans added', pages: 1 },
      'continue-1',
      { shot: 'new-details', section: 'Ordering a design', title: 'New order, step 2: details', pages: 2 },
      'type',
      'teeth',
      'rx',
      'ref',
      'turnaround',
      'review',
      { shot: 'new-review', section: 'Ordering a design', title: 'New order, step 3: check and send', pages: 1 },
    ],
  },
  {
    name: 'alerts',
    link: 'app/alerts',
    steps: [async (c) => void (await c.sleep(1200)), { shot: 'alerts', section: 'Alerts and account', title: 'Alerts' }],
  },
  {
    name: 'account',
    link: 'app/account',
    steps: [async (c) => void (await c.sleep(1200)), { shot: 'account', section: 'Alerts and account', title: 'Account', pages: 3 }],
  },
  {
    name: 'plan',
    link: 'app/billing',
    steps: [async (c) => void (await c.sleep(1500)), { shot: 'plan', section: 'Plan, credits and bills', title: 'Plan and credits', pages: 2 }],
  },
  {
    name: 'invoices',
    link: 'app/account',
    flow: 'dentist-invoices-statements-app',
    steps: [
      'account',
      'invoices',
      { shot: 'invoices', section: 'Plan, credits and bills', title: 'Invoices' },
      'open-invoice',
      { shot: 'pdf', section: 'Plan, credits and bills', title: 'Invoice PDF' },
      'statements',
      { shot: 'statements', section: 'Plan, credits and bills', title: 'Monthly statements' },
    ],
  },
  {
    name: 'prefs',
    link: 'app/account',
    flow: 'dentist-notification-settings-app',
    steps: ['account', 'prefs', { shot: 'notifications', section: 'Alerts and account', title: 'Notification settings', pages: 1 }],
  },
  {
    name: 'scanners',
    link: 'app/account',
    flow: 'dentist-scanners-app',
    steps: ['open', { shot: 'scanners', section: 'Scanners', title: 'Connected scanners', pages: 1 }],
  },
  {
    name: 'language',
    link: 'app/account',
    flow: 'dentist-language-app',
    steps: ['account', 'language', { shot: 'language', section: 'Alerts and account', title: 'Choosing the language' }],
  },
  {
    // Opened by hand first (Account → Delete account): the row sits under the tab bar.
    name: 'delete',
    here: true,
    steps: [{ shot: 'delete-account', section: 'Alerts and account', title: 'Delete account (only look: do not confirm)', pages: 1 }],
  },
  {
    name: 'login',
    steps: [
      async () => signOutRaw(),
      { shot: 'login', section: 'Signing in', title: 'Sign-in screen' },
      async (c) => {
        await c.tap(c.m('auth.login.useEmail'));
        await c.sleep(1200);
      },
      { shot: 'login-email', section: 'Signing in', title: 'Sign in with email' },
      async (c) => {
        await c.tap(new RegExp(`^${c.m('auth.login.skip')}`, 'i'));
        await c.sleep(2500);
      },
      { shot: 'guest-home', section: 'Signing in', title: 'Looking around without an account', pages: 1 },
      async () => signInDemoRaw(),
    ],
  },
];

/* ------------------------------------------------------------------ capture */

const INTERACTIVE = new Set(['Button', 'Link', 'TextField', 'SecureTextField', 'TextArea', 'TextView', 'Switch', 'Slider', 'CheckBox', 'RadioButton', 'Tab', 'PopUpButton', 'SegmentedControl']);

function kindOf(e: El): Cta['kind'] {
  if (/Text|Field|Area/.test(e.type)) return 'field';
  if (e.type === 'Switch') return 'switch';
  if (/^radio button|checkbox/i.test(e.value ?? '')) return 'choice';
  return 'button';
}

/** Interactive elements fully on screen, list rows collapsed to the first one. */
function ctasOf(els: El[], tabs = false): Omit<Cta, 'n'>[] {
  const TAB_Y = PT.h - 100;
  const on = els.filter(
    (e) =>
      e.type !== 'Application' &&
      e.y >= 40 &&
      e.w > 8 &&
      e.h > 8 &&
      (e.y + e.h <= PT.h + 2 || (tabs && e.y > TAB_Y && e.y < PT.h)) &&
      (tabs || !(e.y > TAB_Y && e.type === 'Button' && e.h >= 40 && e.w < PT.w / 4)),
  );
  // Filter chips are plain elements: keep a row of them when one is marked selected.
  const chipRows = new Set(on.filter((e) => e.type === 'GenericElement' && /selected/i.test(e.value ?? '')).map((e) => Math.round(e.y)));
  const picked = on.filter(
    (e) =>
      INTERACTIVE.has(e.type) ||
      (e.type === 'GenericElement' && (chipRows.has(Math.round(e.y)) || /^(radio button|checkbox)/i.test(e.value ?? ''))),
  );
  const groups = new Map<string, number>();
  const shape = (l: string) => l.replace(/[A-Z]{2,}-\d+/g, 'REF').replace(/\d+/g, '#').split(',')[0]!.trim();
  for (const e of picked) groups.set(shape(e.label), (groups.get(shape(e.label)) ?? 0) + 1);
  const seen = new Set<string>();
  const out: Omit<Cta, 'n'>[] = [];
  for (const e of picked.sort((a, b) => (Math.abs(a.y - b.y) < 8 ? a.x - b.x : a.y - b.y))) {
    const key = shape(e.label);
    const count = groups.get(key)!;
    if (count >= 3 && /REF|#/.test(key)) {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    out.push({
      label: e.label || '(icon)',
      kind: kindOf(e),
      x: Math.round(e.x * SCALE),
      y: Math.round(e.y * SCALE),
      w: Math.round(e.w * SCALE),
      h: Math.round(e.h * SCALE),
      ...(count >= 3 && /REF|#/.test(key) ? { repeats: count } : {}),
    });
  }
  return out;
}

async function snap(id: string, shot: Shot, at: string, page: number): Promise<CapturedScreen> {
  const name = page ? `${shot.shot}--${page + 1}` : shot.shot;
  const raw = path.join(OUT, 'dentist', `app-${name}.png`);
  const file = raw.replace(/\.png$/, '.jpg');
  ensureDir(path.dirname(file));
  await sleep(700);
  const els = await screenElements();
  await run('xcrun', ['simctl', 'io', UDID, 'screenshot', '--type=png', raw]);
  await run('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '82', '-Z', String(Math.round(PT.h * SCALE)), raw, '--out', file]);
  execFileSync('rm', ['-f', raw]);
  const found = ctasOf(els, !!shot.tabs && page === 0);
  // The tab bar is not in the accessibility tree: its five buttons sit at fixed places.
  if (shot.tabs && page === 0)
    ['Home', 'Cases', 'New', 'Alerts', 'Account'].forEach((label, i) =>
      found.push({ label, kind: 'button', x: Math.round((14 + i * 83) * SCALE), y: Math.round(850 * SCALE), w: Math.round(66 * SCALE), h: Math.round(56 * SCALE) }),
    );
  const ctas = found.map((c, i) => ({ ...c, n: i + 1 }));
  console.log(`  ✓ ${name} (${ctas.length} buttons)`);
  return {
    id: `app-${name}`,
    audience: 'dentist',
    platform: 'phone',
    section: shot.section,
    title: page ? `${shot.title} (continued)` : shot.title,
    at,
    image: path.relative(OUT, file),
    width: Math.round(PT.w * SCALE),
    height: Math.round(PT.h * SCALE),
    ctas,
  };
  void id;
}

async function main() {
  const only = process.argv.slice(2);
  const store = path.join(OUT, 'dentist', 'screens-app.json');
  const previous: CapturedScreen[] = existsSync(store) ? JSON.parse(readFileSync(store, 'utf8')) : [];
  const byRun = new Map<string, CapturedScreen[]>();
  const save = () => {
    // Keep earlier captures of runs not redone this time, in the RUNS order.
    const result: CapturedScreen[] = [];
    for (const r of RUNS) {
      const mine = byRun.get(r.name);
      if (mine) result.push(...mine);
      else
        result.push(
          ...previous.filter((p) =>
            r.steps.some((s) => typeof s === 'object' && (p.id === `app-${s.shot}` || p.id.startsWith(`app-${s.shot}--`))),
          ),
        );
    }
    writeFileSync(store, JSON.stringify(result, null, 1));
  };
  // Switching language reloads the app: not when only capturing the screen that is open now.
  if (!RUNS.filter((r) => !only.length || only.includes(r.name)).every((r) => r.here)) await useLanguage('en');
  for (const r of RUNS) {
    if (only.length && !only.includes(r.name)) continue;
    console.log(`▶ ${r.name}`);
    const shots: CapturedScreen[] = [];
    try {
      const flow = r.flow
        ? ((await import(pathToFileURL(path.join(FLOWS, `${r.flow}.ts`)).href)) as { default: AppFlow }).default
        : null;
      const vars = (await flow?.prepare?.()) ?? {};
      const c = makeAppCtx('en', vars);
      if (r.name !== 'login' && !r.here) {
        await openLink('app/cases', 1500);
        const start = r.link ?? flow?.start;
        if (start) await c.open(start);
      }
      for (const s of r.steps) {
        if (typeof s === 'string') {
          const fn = flow?.steps[s];
          if (!fn) throw new Error(`No step ${s} in ${r.flow}`);
          await fn(c);
        } else if (typeof s === 'function') await s(c);
        else {
          shots.push(await snap(r.name, s, r.link ?? flow?.start ?? '', 0));
          for (let p = 1; p <= (s.pages ?? 0); p++) {
            await c.scroll('up', 0.6);
            shots.push(await snap(r.name, s, r.link ?? '', p));
          }
          for (let p = 1; p <= (s.pages ?? 0); p++) await c.scroll('down', 0.6);
        }
      }
      byRun.set(r.name, shots);
    } catch (e) {
      console.error(`✗ ${r.name}: ${(e as Error).message.split('\n')[0]}`);
      byRun.set(r.name, shots);
    }
    save();
  }
  await rawTap({ x: 1, y: 1 }, 1).catch(() => false);
}

await main();
