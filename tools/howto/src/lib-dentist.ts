/**
 * Shared helpers for the dentist website flows (src/flows/dentist-*-web.ts).
 * Not a flow itself (kept outside src/flows so `record all` skips it).
 * Demo data only: the demo clinic account and the fixture STL files.
 */
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import type { Locator } from 'playwright';
import { ACCOUNTS, ROOT, WORK } from './config';
import { demoCase, session, type DemoCase, type DemoState, type Session } from './fixtures';
import { ensureDir, ffmpeg, sleep, speak } from './media';
import type { WebCtx } from './web/driver';
import type { HelpLocale } from '../../../apps/web/src/content/help/types';
import { existsSync } from 'node:fs';

const API = process.env.HOWTO_API_URL ?? 'http://localhost:4000';
export const FIXTURES = path.join(ROOT, 'apps/api/prisma/fixtures');
export const SCANS = {
  prep: path.join(FIXTURES, 'sample-prep-scan.stl'),
  opposing: path.join(FIXTURES, 'sample-opposing-scan.stl'),
  bite: path.join(FIXTURES, 'sample-bite-scan.stl'),
};

/**
 * Sign a demo account in through the API, waiting out the one-code-per-30-s
 * limit (several recorders share the demo accounts).
 */
export async function signedIn(email: string): Promise<Session> {
  for (let i = 0; ; i++) {
    try {
      return await session(email);
    } catch (e) {
      const m = /Please wait (\d+)s/.exec((e as Error).message);
      if (!m || i >= 6) throw e;
      await sleep((Number(m[1]) + 1) * 1000);
    }
  }
}

/** Make sure the accounts demoCase() uses are signed in (it does not wait out the code limit). */
export async function warm(): Promise<void> {
  for (const a of [ACCOUNTS.dentist, ACCOUNTS.admin, ACCOUNTS.designer]) await signedIn(a);
}

/** Call the API as a demo account (default: the demo dentist, in the clinic org). */
export async function api<T = unknown>(
  method: string,
  url: string,
  opts: { as?: string; body?: unknown; org?: string } = {},
): Promise<T> {
  const s: Session = await signedIn(opts.as ?? ACCOUNTS.dentist);
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    authorization: `Bearer ${s.token}`,
    'idempotency-key': `howto-${Date.now()}-${Math.random()}`,
  };
  const org = opts.org ?? s.orgId;
  if (org) headers['x-org-id'] = org;
  const r = await fetch(`${API}/v1${url}`, {
    method,
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${url} → ${r.status} ${text.slice(0, 300)}`);
  return (text ? JSON.parse(text) : null) as T;
}

export interface CaseRow {
  id: string;
  reference: string;
  status: string;
  patientReference: string | null;
}

export async function clinicCases(): Promise<CaseRow[]> {
  return (await api<{ items: CaseRow[] }>('GET', '/cases?limit=100')).items;
}

/** A fresh demo case with its own patient reference (shown on camera). */
export async function freshCase(state: DemoState, patient = demoPatient()): Promise<DemoCase & { patient: string }> {
  await warm();
  const c = await demoCase(state, { patient });
  return { ...c, patient };
}

export function demoPatient(): string {
  return `PT-${Math.floor(2000 + Math.random() * 7000)}`;
}

/**
 * A case whose files are released. The demo clinic's plan credits usually cover
 * approval; if they ran out, the case is paid through the local test provider.
 */
export async function releasedCase(): Promise<DemoCase & { patient: string }> {
  const c = await freshCase('AWAITING_PAYMENT');
  for (let i = 0; i < 20; i++) {
    const s = (await api<{ status: string }>('GET', `/cases/${c.id}`)).status;
    if (s === 'FILES_RELEASED' || s === 'COMPLETED') return c;
    if (s === 'AWAITING_PAYMENT') {
      const p = await api<{ id: string; provider: string }>('POST', '/payments', { body: { caseIds: [c.id] } });
      if (!/TEST/i.test(p.provider)) throw new Error(`Payment provider is ${p.provider}, not the test provider`);
      await api('POST', `/payments/${p.id}/confirm`, { body: {} });
    }
    await sleep(500);
  }
  throw new Error('Case files were not released');
}

/** Would approving one more crown be covered by the clinic's plan credits? */
export async function creditsCoverACrown(): Promise<boolean> {
  const q = await api<{ coverage?: { coveredByCredits: boolean } }>('POST', '/quote', {
    body: { caseTypeCode: 'CROWN', tierCode: 'STANDARD', teeth: [36] },
  });
  return !!q.coverage?.coveredByCredits;
}

/**
 * A case waiting for payment. When credits are used up, a fresh demo case;
 * otherwise an existing one from the demo clinic (newest first).
 */
export async function awaitingPaymentCase(): Promise<{ id: string; reference: string }> {
  if (!(await creditsCoverACrown())) {
    const c = await freshCase('AWAITING_PAYMENT');
    const s = (await api<{ status: string }>('GET', `/cases/${c.id}`)).status;
    if (s === 'AWAITING_PAYMENT') return c;
  }
  const waiting = (await clinicCases()).filter((c) => c.status === 'AWAITING_PAYMENT');
  const pick = waiting.find((c) => !c.reference.startsWith('DEMO-')) ?? waiting[0];
  if (!pick) throw new Error('No demo case is waiting for payment (plan credits still cover approvals)');
  return pick;
}

/** Serve one fixture file on a local link (for "Import from a link"). Closes with the process. */
export async function localShareLink(file: string, name: string): Promise<string> {
  const buf = readFileSync(file);
  const server = createServer((req, res) => {
    res.writeHead(200, {
      'content-type': 'application/octet-stream',
      'content-length': buf.length,
      'content-disposition': `attachment; filename="${name}"`,
    });
    res.end(buf);
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  server.unref();
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/s/${name}`;
}

/* ───────────────────────────── On-camera motions ───────────────────────────── */

/** Scroll smoothly (mouse wheel) until the target sits near the top third of the view. */
export async function glide(c: WebCtx, target: Locator, at = 0.22): Promise<void> {
  await target.waitFor({ state: 'attached', timeout: 20_000 });
  const vh = c.page.viewportSize()?.height ?? 864;
  // The wheel scrolls what is under the pointer: bring it over the page content first.
  const first = await target.boundingBox();
  if (first) await c.page.mouse.move(Math.max(320, first.x + Math.min(first.width / 2, 200)), vh * 0.55, { steps: 14 });
  for (let i = 0; i < 40; i++) {
    const box = await target.boundingBox();
    if (!box) break;
    const delta = box.y - vh * at;
    if (Math.abs(delta) < 40) break;
    const lastY = box.y;
    await c.page.mouse.wheel(0, Math.sign(delta) * Math.min(Math.abs(delta), 140));
    await sleep(45);
    const after = await target.boundingBox();
    if (after && Math.abs(after.y - lastY) < 2) break; // page can't scroll further
  }
  await sleep(250);
}

/** Pause that keeps the pointer still. */
export const pause = (ms: number) => sleep(ms);

/**
 * Give every step a short still moment before it moves, so the new caption is
 * on screen before the pointer acts (the screen video runs slightly ahead of
 * the step markers).
 */
export function lead(
  steps: Record<string, (c: WebCtx) => Promise<void>>,
  ms = 800,
): Record<string, (c: WebCtx) => Promise<void>> {
  return Object.fromEntries(
    Object.entries(steps).map(([k, fn]) => [
      k,
      async (c: WebCtx) => {
        // Fail instead of waiting forever if a control is missing.
        c.page.setDefaultTimeout(25_000);
        await sleep(ms);
        await fn(c);
      },
    ]),
  );
}

/** Drag files from outside the window onto a drop zone (real dragover + drop events). */
export async function dropFiles(c: WebCtx, zone: Locator, files: string[]): Promise<void> {
  const payload = files.map((f) => ({
    name: path.basename(f),
    b64: readFileSync(f).toString('base64'),
  }));
  await glide(c, zone, 0.3);
  const box = await zone.boundingBox();
  if (!box) throw new Error('Drop zone not visible');
  // Come in from the left edge, as if dragging from the desktop.
  await c.page.mouse.move(box.x - 140, box.y + box.height / 2 + 60, { steps: 6 });
  const handle = await zone.elementHandle();
  const dt = await c.page.evaluateHandle((items) => {
    const d = new DataTransfer();
    for (const it of items) {
      const bin = atob(it.b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      d.items.add(new File([bytes], it.name, { type: 'model/stl' }));
    }
    return d;
  }, payload);
  await c.hover(zone);
  await handle!.dispatchEvent('dragenter', { dataTransfer: dt });
  await handle!.dispatchEvent('dragover', { dataTransfer: dt });
  await sleep(900);
  await handle!.dispatchEvent('drop', { dataTransfer: dt });
}

/** A small demo "intraoral photo" (drawn in the page), as a PNG buffer. */
export async function demoPhoto(c: WebCtx, caption: string): Promise<Buffer> {
  // Plain string: tsx would add helper calls to a compiled function that the page doesn't have.
  const url = await c.page.evaluate(`(() => {
    const text = ${JSON.stringify(caption)};
    const cv = document.createElement('canvas');
    cv.width = 640;
    cv.height = 420;
    const g = cv.getContext('2d');
    const bg = g.createLinearGradient(0, 0, 640, 420);
    bg.addColorStop(0, '#3b1d1d');
    bg.addColorStop(1, '#7a3b3b');
    g.fillStyle = bg;
    g.fillRect(0, 0, 640, 420);
    g.fillStyle = '#d86f7a';
    g.fillRect(0, 250, 640, 170);
    // Three teeth on the gum line; the middle one is a prepared stump.
    for (const [x, w, h, col] of [[90, 140, 120, '#f4efe3'], [260, 120, 70, '#e9dcc0'], [410, 140, 125, '#f4efe3']]) {
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(x, 260);
      g.quadraticCurveTo(x - 6, 260 - h, x + w / 2, 260 - h - 18);
      g.quadraticCurveTo(x + w + 6, 260 - h, x + w, 260);
      g.closePath();
      g.fill();
    }
    g.strokeStyle = '#B8E655';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(320, 215, 78, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = 'rgba(0,0,0,.55)';
    g.fillRect(0, 370, 640, 50);
    g.fillStyle = '#fff';
    g.font = '600 22px sans-serif';
    g.fillText(text, 20, 403);
    return cv.toDataURL('image/png');
  })()`);
  return Buffer.from((url as string).split(',')[1]!, 'base64');
}

/** Hide developer-only buttons that show one-time codes (e.g. "Dev 123456") and return the code. */
export async function takeDevCode(c: WebCtx, scope: Locator): Promise<string> {
  const btn = scope.getByRole('button', { name: /^Dev \d{4,8}$/ }).first();
  await btn.waitFor({ timeout: 15_000 });
  const code = ((await btn.textContent()) ?? '').replace(/\D/g, '');
  await btn.evaluate((el) => ((el as HTMLElement).style.display = 'none'));
  return code;
}

/** Type like a person, a bit slower for short codes. */
export async function typeSlow(c: WebCtx, target: Locator, text: string, delay = 120): Promise<void> {
  await c.hover(target);
  await target.click();
  await target.pressSequentially(text, { delay });
}

/** Click a button that opens the file picker and choose these files (path or in-memory). */
export async function pickFiles(
  c: WebCtx,
  button: Locator,
  files: string[] | { name: string; mimeType: string; buffer: Buffer }[],
): Promise<void> {
  const chooser = c.page.waitForEvent('filechooser', { timeout: 10_000 });
  await c.click(button);
  await (await chooser).setFiles(files as never);
}

/** A short spoken voice note (macOS voice), as an .m4a file. */
export async function voiceNote(locale: HelpLocale, text: string): Promise<string> {
  const s = await speak(locale, text);
  const dir = ensureDir(path.join(WORK, 'dentist-assets'));
  const out = path.join(dir, `${path.basename(s.file, '.wav')}-voice-note.m4a`);
  if (!existsSync(out)) await ffmpeg(['-y', '-i', s.file, '-c:a', 'aac', '-b:a', '96k', out]);
  return out;
}

/** Drag on the 3D preview to turn the model, then zoom with the wheel. */
export async function orbit(c: WebCtx, canvas: Locator): Promise<void> {
  const box = await canvas.boundingBox();
  if (!box) throw new Error('3D preview not visible');
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await c.page.mouse.move(cx - 60, cy, { steps: 14 });
  await c.page.mouse.down();
  await c.page.mouse.move(cx + 140, cy - 40, { steps: 45 });
  await c.page.mouse.move(cx + 40, cy + 60, { steps: 35 });
  await c.page.mouse.up();
  await sleep(400);
  for (let i = 0; i < 6; i++) {
    await c.page.mouse.wheel(0, -120);
    await sleep(120);
  }
}

/** A link in the left side menu, by its path (/app/cases …), labelled in the recording language. */
export function sideNav(c: WebCtx, href: string): Locator {
  return c.page
    .getByRole('navigation')
    .getByRole('link', { name: c.m(`common.navItems.${href}`), exact: true })
    .first();
}

/** Wait for the page's data to settle after a navigation. */
export async function settle(c: WebCtx, url?: RegExp): Promise<void> {
  if (url) await c.page.waitForURL(url, { timeout: 30_000 });
  await c.page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => undefined);
  await sleep(300);
}

/** Accessible-name matcher: starts with this label (for names with counts, e.g. "Unread 26"). */
export function startsWith(label: string): RegExp {
  return new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
}

/** The demo dentist's saved profile (name, locale) as the API has it. */
export async function me(): Promise<{ name: string; locale: string | null; countryCode: string | null }> {
  return api('GET', '/me');
}

/** Upload one fixture file to a case as the demo dentist (same steps as the web uploader). */
export async function uploadFixture(caseId: string, kind: string, slot: string | undefined, file: string): Promise<string> {
  const { createHash } = await import('node:crypto');
  const buf = readFileSync(file);
  const sha256 = createHash('sha256').update(buf).digest('hex');
  const p = await api<{ fileId: string; parts: { url: string }[] }>('POST', '/files/presign', {
    body: { caseId, kind, slot, fileName: path.basename(file), sizeBytes: buf.length, contentType: 'model/stl', sha256 },
  });
  const put = await fetch(new URL(p.parts[0]!.url, API), {
    method: 'PUT',
    headers: { 'content-type': 'application/octet-stream' },
    body: buf,
  });
  if (!put.ok) throw new Error(`upload PUT → ${put.status}`);
  const done = await api<{ id: string }>('POST', `/files/uploads/${p.fileId}/complete`, {
    body: { parts: [{ partNumber: 1, etag: put.headers.get('etag') }], sha256, sizeBytes: buf.length },
  });
  return done.id;
}

/**
 * A crown case that intake review puts on hold ("Info needed"), with a note
 * from the design team saying what is missing.
 */
export async function onHoldCase(note: string): Promise<{ id: string; reference: string; patient: string }> {
  const patient = demoPatient();
  const order = await api<{ cases: { id: string; reference: string }[] }>('POST', '/orders', {
    body: {
      cases: [
        {
          caseTypeCode: 'CROWN',
          tierCode: 'STANDARD',
          teeth: [{ fdi: 36 }],
          rx: { shade: 'A2', material: 'ZIRCONIA', manufacturingMethod: 'MILL' },
          patientReference: patient,
        },
      ],
    },
  });
  const c = order.cases[0]!;
  await uploadFixture(c.id, 'SCAN_PREP', 'prep', SCANS.prep);
  await uploadFixture(c.id, 'SCAN_OPPOSING', 'opposing', SCANS.opposing);
  await uploadFixture(c.id, 'SCAN_BITE', 'bite', SCANS.bite);
  const q = await api<{ totalMinor: number }>('POST', '/quote', {
    body: { caseTypeCode: 'CROWN', tierCode: 'STANDARD', teeth: [36] },
  });
  await api('POST', `/cases/${c.id}/submit`, { body: { expectedTotalMinor: q.totalMinor } });
  const doc = await signedIn(ACCOUNTS.dentist);
  let status = '';
  for (let i = 0; i < 20; i++) {
    status = (await api<{ status: string }>('GET', `/cases/${c.id}`)).status;
    if (status !== 'SUBMITTED' && status !== 'VALIDATING') break;
    await sleep(500);
  }
  // Intake review puts it on hold the way the design team would.
  if (status === 'INTAKE_REVIEW')
    await api('POST', `/cases/${c.id}/transition`, {
      as: ACCOUNTS.admin,
      org: doc.orgId,
      body: { to: 'ON_HOLD', reasonCode: 'MISSING_SCAN', note },
    });
  status = (await api<{ status: string }>('GET', `/cases/${c.id}`)).status;
  if (status !== 'ON_HOLD') throw new Error(`Case did not go on hold (status ${status})`);
  await api('POST', `/cases/${c.id}/notes`, { as: ACCOUNTS.admin, org: doc.orgId, body: { body: note, visibility: 'CUSTOMER' } });
  return { ...c, patient };
}

/**
 * A case with two drafts: Draft 1 got a change request, the designer sent
 * Draft 2, and it is ready to review again (PREVIEW_READY).
 */
export async function twoDraftCase(): Promise<DemoCase & { patient: string }> {
  const c = await freshCase('REVISION_REQUESTED');
  const doc = await signedIn(ACCOUNTS.dentist);
  const status = async () => (await api<{ status: string }>('GET', `/cases/${c.id}`)).status;
  const crown = await uploadAs(ACCOUNTS.designer, c.id, 'OUTPUT_RESTORATION', path.join(FIXTURES, 'sample-tooth-crown.stl'));
  const v = await api<{ id: string }>('POST', `/cases/${c.id}/design-versions`, {
    as: ACCOUNTS.designer,
    org: doc.orgId,
    body: { outputFileIds: [crown], notes: 'Draft 2: opened the contact with 37 slightly.' },
  });
  if ((await status()) === 'IN_QC')
    await api('POST', `/cases/${c.id}/transition`, { as: ACCOUNTS.admin, org: doc.orgId, body: { to: 'PREVIEW_PROCESSING' } });
  for (let i = 0; i < 20 && (await status()) !== 'PREVIEW_READY'; i++) await sleep(500);
  if ((await status()) !== 'PREVIEW_READY') throw new Error(`Draft 2 not ready (${await status()})`);
  return { ...c, versionId: v.id };
}

async function uploadAs(email: string, caseId: string, kind: string, file: string): Promise<string> {
  const { createHash } = await import('node:crypto');
  const doc = await signedIn(ACCOUNTS.dentist);
  const buf = readFileSync(file);
  const sha256 = createHash('sha256').update(buf).digest('hex');
  const p = await api<{ fileId: string; parts: { url: string }[] }>('POST', '/files/presign', {
    as: email,
    org: doc.orgId,
    body: { caseId, kind, fileName: path.basename(file), sizeBytes: buf.length, contentType: 'model/stl', sha256 },
  });
  const put = await fetch(new URL(p.parts[0]!.url, API), {
    method: 'PUT',
    headers: { 'content-type': 'application/octet-stream' },
    body: buf,
  });
  if (!put.ok) throw new Error(`upload PUT → ${put.status}`);
  const done = await api<{ id: string }>('POST', `/files/uploads/${p.fileId}/complete`, {
    as: email,
    org: doc.orgId,
    body: { parts: [{ partNumber: 1, etag: put.headers.get('etag') }], sha256, sizeBytes: buf.length },
  });
  return done.id;
}

/** Open another page of the site (a cut, for overview videos). */
export async function go(c: WebCtx, pathname: string): Promise<void> {
  await c.page.goto(new URL(pathname, c.page.url()).href);
  await settle(c);
}

/** A dialog's Cancel button (the shared confirm dialog labels it "Cancel" in every language). */
export function cancelButton(c: WebCtx, dialog: Locator): Locator {
  const local = c.m('account.common.cancel').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return dialog.getByRole('button', { name: new RegExp(`^(Cancel|${local})$`) }).first();
}

/** The language being recorded (prepare() is not told; read it from the command line). */
export function recordingLocale(): HelpLocale {
  const arg = process.argv.find((a) => a.startsWith('--lang='))?.slice(7).split(',')[0];
  return (['en', 'ar', 'fr', 'ru'].includes(arg ?? '') ? arg : 'en') as HelpLocale;
}

/**
 * Alerts are written in the account's saved language when they are created.
 * Make the demo data with the recording language saved, then put the old one back.
 */
export async function inRecordingLocale<T>(fn: () => Promise<T>): Promise<T> {
  const before = (await me()).locale ?? 'en';
  const want = recordingLocale();
  if (before !== want) await api('PATCH', '/me', { body: { locale: want } });
  try {
    return await fn();
  } finally {
    if (before !== want) await api('PATCH', '/me', { body: { locale: before } });
  }
}

