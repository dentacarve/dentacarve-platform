/**
 * Phase 4 (integrations-ai) demo backend: connected scanners, imported scans,
 * share links and the scan pre-check. Plugged into mockServer's router.
 */
import type {
  CaseScanQuality,
  ConnectorInfo,
  ScanAnalysisDto,
  ScanIssue,
  ScannerConnectionDto,
  ScannerImportDto,
  SyncResult,
} from '@dd/shared';
import { file, type MockCase } from './mockData';

export interface ScannerDb {
  connections: ScannerConnectionDto[];
  imports: ScannerImportDto[];
  /** caseId → epoch ms of the last "Check again". */
  rechecks: Record<string, number>;
  seq: number;
}

export function freshScanners(): ScannerDb {
  return { connections: [], imports: [], rechecks: {}, seq: 1 };
}

export interface ScannerCtx {
  db: ScannerDb;
  orgId: string;
  cases: MockCase[];
  /** Creates a DRAFT case the same way POST /v1/cases does. */
  createDraft: (input: {
    caseTypeCode: string;
    teeth: number[];
    patientReference?: string | null;
  }) => Promise<MockCase>;
  save: () => void;
}

const now = () => new Date().toISOString();
const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
const err = (status: number, code: string, message: string) =>
  json(status, { error: { code, message, requestId: `mock-${Date.now()}` } });

const CONNECTORS: ConnectorInfo[] = [
  {
    code: 'MOCK',
    name: 'Demo scanner',
    vendor: 'DentaCarve',
    auth: 'NONE',
    availability: 'DEV_ONLY',
    enabled: true,
    configured: true,
    supportsWebhooks: false,
    supportsPushBack: false,
    description: 'A pretend scanner cloud for trying the flow. New scans appear when you sync.',
    docsUrl: null,
  },
  {
    code: 'SHARE_LINK',
    name: 'Share links & email-in',
    vendor: 'Any scanner',
    auth: 'NONE',
    availability: 'AVAILABLE',
    enabled: true,
    configured: true,
    supportsWebhooks: true,
    supportsPushBack: false,
    description: 'Paste a download link, or forward scanner share emails to your private address.',
    docsUrl: null,
  },
  ...(
    [
      ['MEDIT', 'Medit Link', 'Medit'],
      ['THREESHAPE', '3Shape Communicate', '3Shape'],
      ['ITERO', 'iTero', 'Align Technology'],
      ['DEXIS', 'DEXIS IS Cloud', 'Dentsply Sirona / DEXIS'],
    ] as const
  ).map(([code, name, vendor]): ConnectorInfo => ({
    code,
    name,
    vendor,
    auth: 'OAUTH2',
    availability: 'PARTNER_REQUIRED',
    enabled: true,
    configured: false,
    supportsWebhooks: true,
    supportsPushBack: code === 'MEDIT' || code === 'THREESHAPE',
    description: `Scans from your ${vendor} account arrive automatically.`,
    docsUrl: null,
  })),
];

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function randomAddress(): string {
  return `scans+${Math.random().toString(36).slice(2, 10)}@in.dentaforge.local`;
}

function newImport(
  x: ScannerCtx,
  conn: ScannerConnectionDto,
  title: string,
  files: { name: string; kind: string; sizeBytes: number | null }[],
  teeth: number[] = [],
): ScannerImportDto {
  x.db.seq += 1;
  const id = `simp_${Date.now()}_${x.db.seq}`;
  const imp: ScannerImportDto = {
    id,
    connectionId: conn.id,
    connector: conn.connector,
    externalId: `ext_${x.db.seq}`,
    title,
    patientRef: `PT-${1000 + x.db.seq}`,
    scannedAt: new Date(Date.now() - 20 * 60_000).toISOString(),
    status: 'NEW',
    caseId: null,
    caseReference: null,
    files: files.map((f, i) => ({
      externalFileId: `${id}_f${i}`,
      name: f.name,
      kind: f.kind,
      sizeBytes: f.sizeBytes,
      fileId: null,
    })),
    teeth,
    suggestedCaseTypeCode: 'CROWN',
    error: null,
    createdAt: now(),
  };
  x.db.imports.unshift(imp);
  conn.importsCount += 1;
  return imp;
}

function simulateScan(x: ScannerCtx, conn: ScannerConnectionDto): SyncResult {
  const n = x.db.seq;
  const withTeeth = n % 2 === 0;
  newImport(
    x,
    conn,
    withTeeth ? `Crown prep · ${n % 3 === 0 ? 'UR6' : 'LL6'}` : 'Full-arch scan',
    [
      { name: 'upper_jaw.stl', kind: 'SCAN_PREP', sizeBytes: 18_200_000 },
      { name: 'lower_jaw.stl', kind: 'SCAN_OPPOSING', sizeBytes: 16_700_000 },
      {
        name: n % 3 === 0 ? 'bite_partial_low.stl' : 'bite.stl',
        kind: 'SCAN_BITE',
        sizeBytes: 2_100_000,
      },
    ],
    withTeeth ? [n % 3 === 0 ? 16 : 36] : [],
  );
  conn.lastSyncAt = now();
  conn.lastSyncStatus = 'SUCCEEDED';
  return { status: 'SUCCEEDED', found: 1, imported: 1, deduped: 0, error: null };
}

const KIND_FOR: Record<string, MockCase['files'][number]['kind']> = {
  SCAN_PREP: 'SCAN_PREP',
  SCAN_OPPOSING: 'SCAN_OPPOSING',
  SCAN_BITE: 'SCAN_BITE',
};
const SLOT_FOR: Record<string, string> = {
  SCAN_PREP: 'prep',
  SCAN_OPPOSING: 'opposing',
  SCAN_BITE: 'bite',
};

/** Deterministic fake pre-check per file; "partial", "blur" or "_low" in a name → a blocking result. */
function analyse(c: MockCase, f: MockCase['files'][number], pending: boolean): ScanAnalysisDto {
  const lower = f.displayName.toLowerCase();
  const bad = /_low\b|blur|partial/.test(lower);
  const score = bad ? 34 : 62 + (hash(f.displayName + c.id) % 38);
  const verdict = score < 40 ? 'BLOCK' : score < 70 ? 'WARN' : 'OK';
  const issues: ScanIssue[] = [];
  if (bad)
    issues.push({
      code: 'HOLES',
      severity: 'error',
      message: 'Large holes in the mesh near the margin — rescan this area.',
    });
  if (verdict === 'WARN')
    issues.push({
      code: 'LOW_DENSITY',
      severity: 'warn',
      message: 'Sparse mesh on the distal side; the designer may ask for a rescan.',
    });
  if (!issues.length)
    issues.push({ code: 'UNITS_MM', severity: 'info', message: 'Units look like millimetres.' });
  return {
    id: `san_${f.id}`,
    fileId: f.id,
    fileName: f.displayName,
    slot: f.slot,
    kind: f.kind,
    status: pending ? 'RUNNING' : 'DONE',
    engine: 'mock',
    score: pending ? null : score,
    verdict: pending ? null : verdict,
    jaw: f.slot === 'opposing' ? 'LOWER' : f.slot === 'bite' ? 'BOTH' : 'UPPER',
    toothRegions: pending ? null : 14,
    summary: pending
      ? null
      : bad
        ? 'Incomplete scan.'
        : verdict === 'WARN'
          ? 'Usable, with warnings.'
          : 'Clean, closed mesh.',
    issues: pending ? [] : issues,
    suggestedCaseTypeCode: null,
    estimatedDesignerMinutes: null,
    error: null,
    updatedAt: now(),
  };
}

function scanQuality(x: ScannerCtx, c: MockCase): CaseScanQuality {
  const t = Date.now();
  const recheck = x.db.rechecks[c.id] ?? 0;
  const inputs = c.files.filter((f) => f.kind.startsWith('SCAN_'));
  const files = inputs.map((f) =>
    analyse(c, f, t - Date.parse(f.createdAt) < 5_000 || t - recheck < 4_000),
  );
  const rank = { OK: 0, WARN: 1, BLOCK: 2 } as const;
  const done = files.filter((f) => f.verdict);
  const verdict = done.reduce<ScanAnalysisDto['verdict']>(
    (w, f) => (!w || rank[f.verdict!] > rank[w] ? f.verdict : w),
    null,
  );
  const thresholds = { warnBelowScore: 70, blockBelowScore: 40, blockSubmit: false };
  return {
    caseId: c.id,
    verdict,
    pending: files.some((f) => f.status === 'RUNNING'),
    submitBlocked: thresholds.blockSubmit && verdict === 'BLOCK',
    thresholds,
    files,
    suggestedCaseTypeCode: null,
    estimatedDesignerMinutes: done.length ? 25 + c.teeth.length * 10 : null,
  };
}

/** Returns a Response for Phase 4 integration routes, or null when the path isn't one of them. */
export async function scannerRoute(
  x: ScannerCtx,
  method: string,
  path: string,
  query: { get(k: string): string | null },
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- mock request bodies are free-form JSON
  body: any,
): Promise<Response | null> {
  let m: RegExpMatchArray | null;
  const d = x.db;

  if ((m = path.match(/^\/v1\/cases\/([^/]+)\/scan-quality(\/rerun)?$/))) {
    const c = x.cases.find((y) => y.id === decodeURIComponent(m![1]!));
    if (!c) return err(404, 'NOT_FOUND', 'Case not found');
    if (m[2] && method === 'POST') {
      d.rechecks[c.id] = Date.now();
      x.save();
    }
    return json(200, scanQuality(x, c));
  }

  if (!path.startsWith('/v1/integrations/')) return null;

  if (path === '/v1/integrations/connectors' && method === 'GET') return json(200, CONNECTORS);
  if (path === '/v1/integrations/connections' && method === 'GET')
    return json(
      200,
      d.connections.filter((c) => c.status !== 'DISCONNECTED'),
    );
  if (path === '/v1/integrations/connections' && method === 'POST') {
    const info = CONNECTORS.find((c) => c.code === body?.connector);
    if (!info) return err(422, 'VALIDATION_FAILED', 'Unknown scanner');
    if (info.availability === 'PARTNER_REQUIRED')
      return err(
        409,
        'CONNECTOR_UNAVAILABLE',
        `${info.name} isn't available yet — we're waiting on partner access.`,
      );
    const existing = d.connections.find(
      (c) => c.connector === info.code && c.status !== 'DISCONNECTED',
    );
    if (existing) return json(200, { connection: existing, authorizeUrl: null });
    d.seq += 1;
    const conn: ScannerConnectionDto = {
      id: `scon_${Date.now()}_${d.seq}`,
      organizationId: x.orgId,
      connector: info.code,
      connectorName: info.name,
      status: 'ACTIVE',
      displayName:
        info.code === 'MOCK'
          ? String(body?.accountLabel ?? 'Demo scanner · Chairside 1')
          : info.name,
      externalAccountId: `acct_${d.seq}`,
      lastSyncAt: null,
      lastSyncStatus: null,
      lastError: null,
      importsCount: 0,
      createdAt: now(),
    };
    d.connections.push(conn);
    if (info.code === 'MOCK') simulateScan(x, conn);
    x.save();
    return json(201, {
      connection: info.code === 'SHARE_LINK' ? { ...conn, inboundAddress: randomAddress() } : conn,
      authorizeUrl: null,
    });
  }
  if (
    (m = path.match(
      /^\/v1\/integrations\/connections\/([^/]+)(?:\/(sync|inbound-address|mock\/simulate))?$/,
    ))
  ) {
    const conn = d.connections.find(
      (c) => c.id === decodeURIComponent(m![1]!) && c.status !== 'DISCONNECTED',
    );
    if (!conn) return err(404, 'NOT_FOUND', 'Connection not found');
    const action = m[2];
    if (!action && method === 'DELETE') {
      conn.status = 'DISCONNECTED';
      x.save();
      return json(204);
    }
    if (action === 'sync' && method === 'POST') {
      // The demo scanner gets a new scan roughly every other sync.
      const r: SyncResult =
        conn.connector === 'MOCK' && Math.random() < 0.5
          ? simulateScan(x, conn)
          : { status: 'SUCCEEDED', found: 0, imported: 0, deduped: 0, error: null };
      conn.lastSyncAt = now();
      conn.lastSyncStatus = r.status;
      x.save();
      return json(200, r);
    }
    if (action === 'mock/simulate' && method === 'POST') {
      if (conn.connector !== 'MOCK')
        return err(409, 'NOT_MOCK', 'Only the demo scanner can simulate scans');
      const r = simulateScan(x, conn);
      x.save();
      return json(200, r);
    }
    if (action === 'inbound-address' && method === 'POST') {
      if (conn.connector !== 'SHARE_LINK')
        return err(409, 'NO_INBOUND', 'Only share-link connections have an email address');
      return json(200, { ...conn, inboundAddress: randomAddress() });
    }
  }

  if (path === '/v1/integrations/imports' && method === 'GET') {
    const status = query.get('status');
    return json(
      200,
      d.imports.filter((i) => (status ? i.status === status : i.status !== 'IGNORED')),
    );
  }
  if (path === '/v1/integrations/share-link' && method === 'POST') {
    const url = String(body?.url ?? '');
    if (!/^https?:\/\//i.test(url))
      return err(422, 'VALIDATION_FAILED', 'That doesn’t look like a link');
    let conn = d.connections.find(
      (c) => c.connector === 'SHARE_LINK' && c.status !== 'DISCONNECTED',
    );
    if (!conn) {
      d.seq += 1;
      conn = {
        id: `scon_${Date.now()}_${d.seq}`,
        organizationId: x.orgId,
        connector: 'SHARE_LINK',
        connectorName: 'Share links & email-in',
        status: 'ACTIVE',
        displayName: 'Share links & email-in',
        externalAccountId: `acct_${d.seq}`,
        lastSyncAt: null,
        lastSyncStatus: null,
        lastError: null,
        importsCount: 0,
        createdAt: now(),
      };
      d.connections.push(conn);
    }
    const tail = decodeURIComponent(url.split('?')[0]!.split('/').pop() || '') || 'scan.zip';
    const name = /\.(stl|ply|obj|zip)$/i.test(tail) ? tail : `${tail || 'scan'}.zip`;
    const imp = newImport(x, conn, body?.title ?? `Shared link · ${name}`, [
      { name, kind: 'SCAN_ARCH', sizeBytes: null },
    ]);
    conn.lastSyncAt = now();
    conn.lastSyncStatus = 'SUCCEEDED';
    x.save();
    return json(201, imp);
  }
  if (
    (m = path.match(/^\/v1\/integrations\/imports\/([^/]+)\/(case|ignore|push-back)$/)) &&
    method === 'POST'
  ) {
    const imp = d.imports.find((i) => i.id === decodeURIComponent(m![1]!));
    if (!imp) return err(404, 'NOT_FOUND', 'Import not found');
    if (m[2] === 'ignore') {
      imp.status = 'IGNORED';
      x.save();
      return json(200, imp);
    }
    if (m[2] === 'push-back')
      return err(409, 'NOT_SUPPORTED', 'This scanner does not accept files back');
    if (imp.caseId) return json(200, imp); // idempotent
    const teeth: number[] =
      Array.isArray(body?.teeth) && body.teeth.length ? body.teeth : imp.teeth;
    if (!teeth.length) return err(422, 'TEETH_REQUIRED', 'Pick the teeth for this scan first.');
    const c = await x.createDraft({
      caseTypeCode: body?.caseTypeCode ?? imp.suggestedCaseTypeCode ?? 'CROWN',
      teeth,
      patientReference: imp.patientRef ?? null,
    });
    for (const f of imp.files) {
      const cf = {
        ...file(
          KIND_FOR[f.kind] ?? 'SCAN_ARCH',
          f.name,
          f.sizeBytes ?? 12_000_000,
          SLOT_FOR[f.kind] ?? 'arch',
        ),
        createdAt: now(),
      };
      c.files.push(cf);
      f.fileId = cf.id;
    }
    imp.status = 'IMPORTED';
    imp.caseId = c.id;
    imp.caseReference = c.reference;
    imp.teeth = teeth;
    x.save();
    return json(200, imp);
  }
  return null;
}
