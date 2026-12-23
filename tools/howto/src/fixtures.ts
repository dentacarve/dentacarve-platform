/**
 * Fresh demo data for recordings, made through the real API with the seeded
 * demo accounts (dev OTP). Each video makes its own case, so recordings never
 * depend on (or disturb) each other. Demo data only: no real patient files.
 *
 *   const c = await demoCase('PREVIEW_READY');   // { id, reference }
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ACCOUNTS, ROOT, WORK } from './config';

const API = process.env.HOWTO_API_URL ?? 'http://localhost:4000';
const FIX = path.join(ROOT, 'apps/api/prisma/fixtures');

export interface Session {
  token: string;
  userId: string;
  orgId: string;
}

// Sign-ins are kept between runs: a code can only be asked for every 30 s per account.
const STORE = path.join(WORK, 'api-sessions.json');
const sessions = new Map<string, Session & { at: number }>(
  existsSync(STORE) ? Object.entries(JSON.parse(readFileSync(STORE, 'utf8'))) : [],
);
const save = () => {
  mkdirSync(WORK, { recursive: true });
  writeFileSync(STORE, JSON.stringify(Object.fromEntries(sessions)));
};
const FRESH_MS = 10 * 60_000;

async function call<T>(
  method: string,
  url: string,
  opts: { s?: Session; body?: unknown; org?: string; idem?: boolean } = {},
): Promise<T> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (opts.s) headers.authorization = `Bearer ${opts.s.token}`;
  const org = opts.org ?? opts.s?.orgId;
  if (org) headers['x-org-id'] = org;
  if (opts.idem) headers['idempotency-key'] = `howto-${Date.now()}-${Math.random()}`;
  const r = await fetch(`${API}/v1${url}`, {
    method,
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${url} → ${r.status} ${text.slice(0, 300)}`);
  return (text ? JSON.parse(text) : null) as T;
}

/** Sign a demo account in through the API (dev OTP). */
export async function session(email: string): Promise<Session> {
  const hit = sessions.get(email);
  if (hit && Date.now() - hit.at < FRESH_MS) return hit;
  const send = await call<{ challengeId: string; devCode?: string }>('POST', '/auth/otp/send', {
    body: { identifier: email, purpose: 'LOGIN' },
  });
  if (!send.devCode) throw new Error('No dev code: is the API running in development?');
  const v = await call<{ accessToken: string }>('POST', '/auth/otp/verify', {
    body: { challengeId: send.challengeId, code: send.devCode, device: { platform: 'web', appVersion: 'howto' } },
  });
  const me = await call<{ id: string; memberships: { organizationId: string }[] }>('GET', '/me', {
    s: { token: v.accessToken, userId: '', orgId: '' },
  });
  const s = { token: v.accessToken, userId: me.id, orgId: me.memberships[0]?.organizationId ?? '', at: Date.now() };
  sessions.set(email, s);
  save();
  return s;
}

async function upload(s: Session, caseId: string, kind: string, slot: string | undefined, file: string) {
  const buf = readFileSync(path.join(FIX, file));
  const sha256 = createHash('sha256').update(buf).digest('hex');
  const p = await call<{ fileId: string; parts: { url: string }[] }>('POST', '/files/presign', {
    s,
    body: { caseId, kind, slot, fileName: file, sizeBytes: buf.length, contentType: 'model/stl', sha256 },
  });
  const put = await fetch(new URL(p.parts[0]!.url, API), {
    method: 'PUT',
    headers: { 'content-type': 'application/octet-stream' },
    body: buf,
  });
  if (!put.ok) throw new Error(`upload PUT → ${put.status}`);
  const done = await call<{ id: string }>('POST', `/files/uploads/${p.fileId}/complete`, {
    s,
    body: { parts: [{ partNumber: 1, etag: put.headers.get('etag') }], sha256, sizeBytes: buf.length },
  });
  return done.id;
}

export type DemoState =
  | 'DRAFT'
  | 'READY_FOR_ASSIGNMENT'
  | 'ASSIGNED'
  | 'IN_DESIGN'
  | 'IN_QC'
  | 'PREVIEW_READY'
  | 'REVISION_REQUESTED'
  | 'AWAITING_PAYMENT';

const ORDER: DemoState[] = [
  'DRAFT',
  'READY_FOR_ASSIGNMENT',
  'ASSIGNED',
  'IN_DESIGN',
  'IN_QC',
  'PREVIEW_READY',
  'REVISION_REQUESTED',
  'AWAITING_PAYMENT',
];

export interface DemoCase {
  id: string;
  reference: string;
  versionId?: string;
}

/**
 * A crown case for the demo clinic (tooth 36, zirconia), walked to `state`.
 * Designer work is done as `designer` (default the demo designer).
 */
export async function demoCase(
  state: DemoState,
  opts: { dentist?: string; designer?: string; tooth?: number; patient?: string } = {},
): Promise<DemoCase> {
  const reach = (s: DemoState) => ORDER.indexOf(state) >= ORDER.indexOf(s);
  const doc = await session(opts.dentist ?? ACCOUNTS.dentist);
  const ops = await session(ACCOUNTS.admin);
  const des = await session(opts.designer ?? ACCOUNTS.designer);
  const tooth = opts.tooth ?? 36;

  const order = await call<{ cases: { id: string; reference: string }[] }>('POST', '/orders', {
    s: doc,
    idem: true,
    body: {
      cases: [
        {
          caseTypeCode: 'CROWN',
          tierCode: 'STANDARD',
          teeth: [{ fdi: tooth }],
          rx: { shade: 'A2', material: 'ZIRCONIA', manufacturingMethod: 'MILL' },
          patientReference: opts.patient ?? 'DEMO-PATIENT',
        },
      ],
    },
  });
  const c = order.cases[0]!;
  const out: DemoCase = { id: c.id, reference: c.reference };
  if (state === 'DRAFT') return out;

  await upload(doc, c.id, 'SCAN_PREP', 'prep', 'sample-prep-scan.stl');
  await upload(doc, c.id, 'SCAN_OPPOSING', 'opposing', 'sample-opposing-scan.stl');
  await upload(doc, c.id, 'SCAN_BITE', 'bite', 'sample-bite-scan.stl');
  const q = await call<{ totalMinor: number }>('POST', '/quote', {
    s: doc,
    body: { caseTypeCode: 'CROWN', tierCode: 'STANDARD', teeth: [tooth] },
  });
  await call('POST', `/cases/${c.id}/submit`, { s: doc, body: { expectedTotalMinor: q.totalMinor } });
  const now = async () => (await call<{ status: string }>('GET', `/cases/${c.id}`, { s: ops, org: doc.orgId })).status;
  if ((await now()) !== 'READY_FOR_ASSIGNMENT' && (await now()) !== 'ASSIGNED')
    await call('POST', `/cases/${c.id}/transition`, { s: ops, org: doc.orgId, body: { to: 'READY_FOR_ASSIGNMENT' } });
  if (!reach('ASSIGNED')) return out;

  // Auto-assign may already have picked someone: put it on our demo designer.
  await call('POST', `/cases/${c.id}/assign`, {
    s: ops,
    body: { designerUserId: des.userId, reasonCode: 'DEMO', note: 'How-to video demo case' },
  });
  if (!reach('IN_DESIGN')) return out;
  await call('POST', `/cases/${c.id}/transition`, { s: des, org: doc.orgId, body: { to: 'IN_DESIGN' } });
  if (!reach('IN_QC')) return out;

  const crown = await upload(des, c.id, 'OUTPUT_RESTORATION', undefined, 'sample-tooth-crown.stl');
  const v = await call<{ id: string }>('POST', `/cases/${c.id}/design-versions`, {
    s: des,
    body: { outputFileIds: [crown], notes: 'Draft 1' },
  });
  out.versionId = v.id;
  if (!reach('PREVIEW_READY')) return out;

  if ((await now()) === 'IN_QC')
    await call('POST', `/cases/${c.id}/transition`, { s: ops, org: doc.orgId, body: { to: 'PREVIEW_PROCESSING' } });
  for (let i = 0; i < 20 && (await now()) !== 'PREVIEW_READY'; i++) await new Promise((r) => setTimeout(r, 500));
  if (state === 'PREVIEW_READY') return out;

  if (state === 'REVISION_REQUESTED') {
    await call('POST', `/cases/${c.id}/request-changes`, {
      s: doc,
      body: { designVersionId: v.id, comment: 'Please open the contact with 37 a little.' },
    });
    return out;
  }
  await call('POST', `/cases/${c.id}/approve`, { s: doc, body: { designVersionId: v.id } });
  return out;
}
