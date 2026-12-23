/**
 * Shared set-up for the designer / QC how-to videos (website only).
 *
 * `designerCase(state)` makes a fresh demo crown case (tooth 36) with a doctor
 * comment and a short voice note, walked to `state` through the real API with
 * the seeded demo accounts. Demo data only.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { HelpLocale } from '../../../apps/web/src/content/help/types';
import { ACCOUNTS, ROOT, WORK } from './config';
import { demoCase, session, type Session } from './fixtures';
import type { WebCtx } from './web/driver';

const API = process.env.HOWTO_API_URL ?? 'http://localhost:4000';
const FIX = path.join(ROOT, 'apps/api/prisma/fixtures');
/** Our own demo files (exocad-style names, voice note): never real patient data. */
export const DEMO_DIR = '/private/tmp/claude-501/s/330375330428/scratchpad/designer-web';

export const DOCTOR_COMMENT =
  'Please keep the contact with 37 light and the occlusion slightly out of contact. Shade A2, matching 35.';

/** session() with a retry: other recorders may have just asked for a code for the same demo account. */
export async function sess(email: string): Promise<Session> {
  for (let i = 0; ; i++) {
    try {
      return await session(email);
    } catch (e) {
      const m = /wait (\d+)s/.exec((e as Error).message);
      if (!m || i >= 3) throw e;
      await new Promise((r) => setTimeout(r, (Number(m[1]) + 2) * 1000));
    }
  }
}

export async function api<T = unknown>(
  s: Session,
  method: string,
  url: string,
  body?: unknown,
  org?: string,
): Promise<T> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    authorization: `Bearer ${s.token}`,
  };
  if (org ?? s.orgId) headers['x-org-id'] = org ?? s.orgId;
  const r = await fetch(`${API}/v1${url}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${url} → ${r.status} ${text.slice(0, 300)}`);
  return (text ? JSON.parse(text) : null) as T;
}

/** The language being recorded (the CLI's --lang). */
export function recLang(): HelpLocale {
  const a = process.argv.find((x) => x.startsWith('--lang='))?.slice(7) ?? 'en';
  return (a.split(',')[0] ?? 'en') as HelpLocale;
}

async function uploadFile(
  s: Session,
  caseId: string,
  kind: string,
  slot: string | undefined,
  file: string,
  contentType: string,
): Promise<string> {
  const buf = readFileSync(file);
  const sha256 = createHash('sha256').update(buf).digest('hex');
  const p = await api<{ fileId: string; parts: { url: string }[] }>(s, 'POST', '/files/presign', {
    caseId,
    kind,
    slot,
    fileName: path.basename(file),
    sizeBytes: buf.length,
    contentType,
    sha256,
  });
  const put = await fetch(new URL(p.parts[0]!.url, API), {
    method: 'PUT',
    headers: { 'content-type': 'application/octet-stream' },
    body: buf,
  });
  if (!put.ok) throw new Error(`upload PUT → ${put.status}`);
  const done = await api<{ id: string }>(s, 'POST', `/files/uploads/${p.fileId}/complete`, {
    parts: [{ partNumber: 1, etag: put.headers.get('etag') }],
    sha256,
    sizeBytes: buf.length,
  });
  return done.id;
}

/** Demo files: an exocad-style ZIP + loose parts, and a spoken voice note. */
export function demoFiles(): { zip: string; crown: string; voice: string; dir: string } {
  const dir = path.join(DEMO_DIR, 'exocad');
  const zip = path.join(DEMO_DIR, 'DEMO-36 exocad export.zip');
  const voice = path.join(DEMO_DIR, 'doctor-voice-note.m4a');
  if (!existsSync(zip)) {
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    copyFileSync(path.join(FIX, 'sample-tooth-crown.stl'), path.join(dir, 'DEMO -36-crown_cad.stl'));
    copyFileSync(path.join(FIX, 'sample-prep-scan.stl'), path.join(dir, 'DEMO -36-modeldie.stl'));
    copyFileSync(path.join(FIX, 'sample-prep-scan.stl'), path.join(dir, 'DEMO -35-36-37-modelbase.stl'));
    writeFileSync(
      path.join(dir, 'DEMO.constructionInfo'),
      '<?xml version="1.0" encoding="utf-8"?>\n<ConstructionInfo><Teeth><Tooth><Number>36</Number><ReconstructionType>Crown</ReconstructionType><Material>Zirconia</Material></Tooth></Teeth></ConstructionInfo>\n',
    );
    writeFileSync(
      path.join(dir, 'DEMO.html'),
      '<!DOCTYPE html><html><head><meta charset="utf-8"><title>DEMO 36 crown</title></head><body style="font-family:sans-serif;background:#134744;color:#fff;display:grid;place-items:center;height:100vh;margin:0"><p>Demo design preview · crown 36</p></body></html>\n',
    );
    execFileSync('zip', ['-q', '-j', zip, ...['DEMO -36-crown_cad.stl', 'DEMO -36-modeldie.stl', 'DEMO -35-36-37-modelbase.stl', 'DEMO.constructionInfo', 'DEMO.html'].map((f) => path.join(dir, f))]);
  }
  if (!existsSync(voice)) {
    execFileSync('say', [
      '-v',
      'Daniel',
      '-o',
      voice,
      '--data-format=aac',
      'Hi, this is a demo voice note. Please keep the contact with thirty seven light. Thank you.',
    ]);
  }
  return { zip, crown: path.join(dir, 'DEMO -36-crown_cad.stl'), voice, dir };
}

export type DesignerState =
  | 'READY_FOR_ASSIGNMENT'
  | 'ASSIGNED'
  | 'IN_DESIGN'
  | 'IN_QC'
  | 'QC_RETURNED'
  | 'PREVIEW_READY'
  | 'REVISION_REQUESTED'
  | 'AWAITING_PAYMENT';

const ORDER: DesignerState[] = [
  'READY_FOR_ASSIGNMENT',
  'ASSIGNED',
  'IN_DESIGN',
  'IN_QC',
  'QC_RETURNED',
  'PREVIEW_READY',
  'REVISION_REQUESTED',
  'AWAITING_PAYMENT',
];

export interface DesignerCase {
  id: string;
  reference: string;
  versionId?: string;
}

/**
 * A demo crown case (tooth 36) with the doctor's comment and a voice note,
 * walked to `state`. QC_RETURNED = failed once by the QC reviewer (back in design).
 */
export async function designerCase(state: DesignerState, opts: { pins?: boolean } = {}): Promise<DesignerCase> {
  const reach = (s: DesignerState) => ORDER.indexOf(state) >= ORDER.indexOf(s);
  const files = demoFiles();
  const doc = await sess(ACCOUNTS.dentist);
  const ops = await sess(ACCOUNTS.admin);
  const des = await sess(ACCOUNTS.designer);
  const c = await demoCase('DRAFT');
  const out: DesignerCase = { id: c.id, reference: c.reference };

  await api(doc, 'PATCH', `/cases/${c.id}`, { intakeNote: DOCTOR_COMMENT });
  await uploadFile(doc, c.id, 'SCAN_PREP', 'prep', path.join(FIX, 'sample-prep-scan.stl'), 'model/stl');
  await uploadFile(doc, c.id, 'SCAN_OPPOSING', 'opposing', path.join(FIX, 'sample-opposing-scan.stl'), 'model/stl');
  await uploadFile(doc, c.id, 'SCAN_BITE', 'bite', path.join(FIX, 'sample-bite-scan.stl'), 'model/stl');
  await uploadFile(doc, c.id, 'VOICE_NOTE', 'voice', files.voice, 'audio/mp4');
  const q = await api<{ totalMinor: number }>(doc, 'POST', '/quote', {
    caseTypeCode: 'CROWN',
    tierCode: 'STANDARD',
    teeth: [36],
  });
  await api(doc, 'POST', `/cases/${c.id}/submit`, { expectedTotalMinor: q.totalMinor });
  const now = async () => (await api<{ status: string }>(ops, 'GET', `/cases/${c.id}`, undefined, doc.orgId)).status;
  const st = await now();
  if (st !== 'READY_FOR_ASSIGNMENT' && st !== 'ASSIGNED')
    await api(ops, 'POST', `/cases/${c.id}/transition`, { to: 'READY_FOR_ASSIGNMENT' }, doc.orgId);
  if (!reach('ASSIGNED')) {
    // Auto-assign may have picked someone already: put it back in the open queue.
    if ((await now()) === 'ASSIGNED')
      await api(ops, 'POST', `/cases/${c.id}/unassign`, { reasonCode: 'DEMO', note: 'How-to video demo case' }).catch(() => undefined);
    return out;
  }
  await api(ops, 'POST', `/cases/${c.id}/assign`, {
    designerUserId: des.userId,
    reasonCode: 'DEMO',
    note: 'How-to video demo case',
  });
  if (!reach('IN_DESIGN')) return out;
  await api(des, 'POST', `/cases/${c.id}/transition`, { to: 'IN_DESIGN' }, doc.orgId);
  if (!reach('IN_QC')) return out;

  const crown = await uploadFile(des, c.id, 'OUTPUT_RESTORATION', undefined, files.crown, 'model/stl');
  const v = await api<{ id: string }>(des, 'POST', `/cases/${c.id}/design-versions`, {
    outputFileIds: [crown],
    notes: 'Draft 1',
  });
  out.versionId = v.id;
  if (state === 'IN_QC') return out;

  if (state === 'QC_RETURNED') {
    const qc = await sess(ACCOUNTS.qc);
    const view = await api<{ checklist: { code: string }[] }>(qc, 'GET', `/qc/cases/${c.id}`, undefined, doc.orgId);
    await api(qc, 'POST', `/qc/cases/${c.id}/review`, {
      designVersionId: v.id,
      result: 'FAIL',
      checklist: Object.fromEntries(view.checklist.map((i) => [i.code, i.code !== view.checklist[0]?.code])),
      reasonCodes: ['CONTACTS'],
      notes: 'Mesial contact with 35 is open. Please close it to a light contact.',
    }, doc.orgId);
    return out;
  }

  if ((await now()) === 'IN_QC')
    await api(ops, 'POST', `/cases/${c.id}/transition`, { to: 'PREVIEW_PROCESSING' }, doc.orgId);
  for (let i = 0; i < 20 && (await now()) !== 'PREVIEW_READY'; i++) await new Promise((r) => setTimeout(r, 500));
  if (state === 'PREVIEW_READY') return out;
  if (state === 'REVISION_REQUESTED') {
    await api(doc, 'POST', `/cases/${c.id}/request-changes`, {
      designVersionId: v.id,
      comment: 'Please open the contact with 37 a little and lower the distal cusp.',
      categories: [],
      pins: opts.pins
        ? [
            { anchor: { meshId: 'design', position: [3.2, 1.5, 7.2] }, comment: 'Lower this cusp slightly.' },
            { anchor: { meshId: 'design', position: [-5.2, 0.5, 4.5] }, comment: 'Open the contact with 37 a little.' },
          ]
        : [],
    });
    return out;
  }
  await api(doc, 'POST', `/cases/${c.id}/approve`, { designVersionId: v.id });
  return out;
}

/** A message from the demo doctor in the case chat. */
export async function doctorSays(caseId: string, body: string): Promise<void> {
  const doc = await sess(ACCOUNTS.dentist);
  await api(doc, 'POST', `/cases/${caseId}/chat`, { body });
}

/** A small demo picture for chat attachments. */
export function demoImage(): string {
  const f = path.join(DEMO_DIR, 'contact-37.png');
  if (!existsSync(f))
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=0x0A3D32:s=640x400', '-vf',
      "drawbox=x=220:y=110:w=200:h=180:color=0xB8E655:t=fill,drawbox=x=400:y=160:w=120:h=90:color=0xffffff:t=6", '-frames:v', '1', f]);
  return f;
}

interface Profile {
  activeCases: number;
  maxActiveCases: number;
  onShift: boolean;
  shiftStartMinute: number | null;
  shiftEndMinute: number | null;
  timeZone: string;
}

/**
 * The demo designer collects many demo cases: lift the case limit so the queue
 * lets them take `room` more, and make sure they are on shift (admin API).
 */
export async function makeRoom(room = 2): Promise<void> {
  const des = await sess(ACCOUNTS.designer);
  const adm = await sess(ACCOUNTS.admin);
  const p = await api<Profile>(adm, 'GET', `/admin/designers/${des.userId}`);
  const body: Record<string, unknown> = {};
  if (p.maxActiveCases < p.activeCases + room) body.maxActiveCases = Math.min(100, p.activeCases + room);
  if (!p.onShift) {
    body.shiftStartMinute = 0;
    body.shiftEndMinute = 1440;
  }
  if (Object.keys(body).length) await api(adm, 'PUT', `/admin/designers/${des.userId}`, body);
}

/** The demo designer's saved language back to the recording language (the language video changes it). */
export async function resetLocale(account: 'designer' | 'qc' = 'designer'): Promise<void> {
  const s = await sess(ACCOUNTS[account]);
  await api(s, 'PATCH', '/me', { locale: recLang() }).catch(() => undefined);
}

/** Smoothly scroll the page so `target` sits near the top (keeps the pointer visible). */
export async function scrollTo(c: WebCtx, target: ReturnType<WebCtx['page']['locator']>, offset = 120): Promise<void> {
  const box = await target.boundingBox();
  if (!box) return;
  const dy = box.y - offset;
  const steps = Math.max(6, Math.min(30, Math.round(Math.abs(dy) / 40)));
  for (let i = 0; i < steps; i++) {
    await c.page.mouse.wheel(0, dy / steps);
    await c.page.waitForTimeout(25);
  }
  await c.page.waitForTimeout(300);
}

/** A card on the page by its heading text. */
export function card(c: WebCtx, title: string) {
  return c.page.locator('section').filter({ has: c.page.getByRole('heading', { name: title, exact: true }) }).first();
}

/** Upload files through the real "Choose files" button (file chooser). */
export async function chooseFiles(c: WebCtx, button: ReturnType<WebCtx['page']['locator']>, files: string[]): Promise<void> {
  const chooser = c.page.waitForEvent('filechooser');
  await c.click(button);
  await (await chooser).setFiles(files);
}

export const WORK_DIR = WORK;

/** The "Upload this draft" card. */
export function uploadCard(c: WebCtx) {
  return c.page.locator('section').filter({ has: c.page.getByRole('heading', { name: c.m('designer.workbench.uploadDraft'), exact: true }) }).first();
}

/** Pick the demo exocad ZIP through "Choose files" and wait for every part to upload. */
export async function uploadZip(c: WebCtx, wait = true): Promise<void> {
  const card = uploadCard(c);
  await chooseFiles(c, card.getByRole('button', { name: c.m('designer.bundle.chooseButton') }), [demoFiles().zip]);
  await rescrollUpload(c);
  if (wait) await waitUploaded(c);
}

/** Picking files scrolls the page back up: bring the upload card to the top again. */
export async function rescrollUpload(c: WebCtx): Promise<void> {
  await c.page.waitForTimeout(400);
  await scrollTo(c, c.page.getByRole('heading', { name: c.m('designer.workbench.uploadDraft'), exact: true }), 110);
}

export async function waitUploaded(c: WebCtx): Promise<void> {
  const card = uploadCard(c);
  await card.getByLabel(c.m('designer.bundle.uploaded')).nth(5).waitFor({ timeout: 60_000 });
}

/** Tick every required self-check item. */
export async function tickSelfCheck(c: WebCtx, fast = false): Promise<void> {
  const card = c.page.locator('section').filter({ has: c.page.getByRole('heading', { name: c.m('designer.workbench.selfCheck'), exact: true }) }).first();
  const rows = card.locator('li');
  const n = await rows.count();
  for (let i = 0; i < n; i++) {
    const row = rows.nth(i);
    if ((await row.textContent())?.includes(c.m('designer.workbench.optional'))) continue;
    const box = row.getByRole('checkbox');
    if (await box.isChecked()) continue;
    if (fast) await box.check();
    else await c.click(box);
  }
}

/**
 * Give the demo designer exactly one free slot, right before "Get next case" /
 * "Claim". Raising the limit alone never works: the API hands waiting cases out
 * at once (auto-assignment). So: limit = active cases (nobody eligible, nothing
 * moves), then release our own filler case (back to the pool, not to us).
 */
export async function freeOneSlot(fillerId: string): Promise<void> {
  const des = await sess(ACCOUNTS.designer);
  const adm = await sess(ACCOUNTS.admin);
  const p = await api<Profile>(adm, 'GET', `/admin/designers/${des.userId}`);
  const body: Record<string, unknown> = {};
  if (p.maxActiveCases !== p.activeCases) body.maxActiveCases = Math.max(1, Math.min(100, p.activeCases));
  if (!p.onShift) {
    body.shiftStartMinute = 0;
    body.shiftEndMinute = 1440;
  }
  if (Object.keys(body).length) await api(adm, 'PUT', `/admin/designers/${des.userId}`, body);
  await api(adm, 'POST', `/cases/${fillerId}/unassign`, { reasonCode: 'DEMO', note: 'How-to video: free a slot' });
}

/**
 * Call last in `prepare`. The recorder reuses a saved web sign-in for 30 min,
 * but the site rotates its refresh token after the 15-min access token runs
 * out, so a second reuse is treated as token theft and signed out. Drop a
 * saved sign-in older than 12 min, and leave 30 s between two codes for the
 * same account (the API session above may have just asked for one).
 */
export async function settle(account: 'designer' | 'qc' = 'designer'): Promise<void> {
  const web = path.join(WORK, 'web-sessions', `${account}.json`);
  const fresh = existsSync(web) && Date.now() - statSync(web).mtimeMs < 12 * 60_000;
  if (fresh) return;
  rmSync(web, { force: true });
  await codeGap(account);
}

/** Wait until 30 s have passed since the API last asked for a sign-in code for `account`. */
export async function codeGap(account: 'designer' | 'qc' = 'designer'): Promise<void> {
  const store = path.join(WORK, 'api-sessions.json');
  const at = existsSync(store)
    ? ((JSON.parse(readFileSync(store, 'utf8')) as Record<string, { at: number }>)[ACCOUNTS[account]]?.at ?? 0)
    : 0;
  const wait = at + 32_000 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
}

/**
 * The website's "QC review" list only shows cases already taken by this reviewer
 * (GET /qc/queue defaults to scope "mine"; the page has no "take" button), so
 * the demo QC reviewer takes the case through the API first.
 */
export async function qcClaim(caseId: string): Promise<void> {
  const qc = await sess(ACCOUNTS.qc);
  await api(qc, 'POST', `/qc/cases/${caseId}/claim`);
}
