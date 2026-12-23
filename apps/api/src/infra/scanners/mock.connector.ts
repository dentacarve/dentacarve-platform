/**
 * MOCK scanner cloud — drives local development and tests end to end (connect →
 * poll → import → draft case → analysis) with no vendor account. Each mock
 * account has `state.seq` orders (MOCK-<account>-1..seq); "simulate a new scan"
 * bumps the counter. Files are the repo's synthetic fixture scans
 * (apps/api/prisma/fixtures), or a tiny generated STL when those aren't shipped.
 * Webhooks: body {accountId, orderIds}, header x-mock-signature = hex HMAC-SHA256(body).
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type {
  ConnectedAccount,
  ConnectionContext,
  ConnectorCredentials,
  ConnectorStaticInfo,
  ExternalOrder,
  ExternalScanFile,
  FetchedFile,
  ListResult,
  ScannerConnector,
  WebhookEvent,
} from './connector';

const FIXTURES = path.join(__dirname, '../../../prisma/fixtures');

const FILES: { suffix: string; fixture: string; kind: string }[] = [
  { suffix: 'LowerJaw-prep.stl', fixture: 'sample-prep-scan.stl', kind: 'SCAN_PREP' },
  { suffix: 'UpperJaw.stl', fixture: 'sample-opposing-scan.stl', kind: 'SCAN_OPPOSING' },
  { suffix: 'Bite.stl', fixture: 'sample-bite-scan.stl', kind: 'SCAN_BITE' },
];

const TEETH = [36, 46, 26, 16, 21, 11];

/** A closed tetrahedron as binary STL (fallback when fixtures aren't deployed). */
export function tinyStl(): Buffer {
  const v = [
    [0, 0, 0],
    [10, 0, 0],
    [0, 10, 0],
    [0, 0, 10],
  ];
  const f = [
    [0, 2, 1],
    [0, 1, 3],
    [1, 2, 3],
    [0, 3, 2],
  ];
  const buf = Buffer.alloc(84 + 50 * f.length);
  buf.write('DentaCarve mock scan', 0, 'ascii');
  buf.writeUInt32LE(f.length, 80);
  f.forEach((t, i) => {
    const o = 84 + i * 50 + 12;
    t.forEach((vi, j) => v[vi]!.forEach((c, k) => buf.writeFloatLE(c, o + j * 12 + k * 4)));
  });
  return buf;
}

export class MockScannerConnector implements ScannerConnector {
  readonly info: ConnectorStaticInfo = {
    code: 'MOCK',
    name: 'Demo scanner cloud',
    vendor: 'DentaCarve (mock)',
    auth: 'NONE',
    availability: 'DEV_ONLY',
    supportsWebhooks: true,
    supportsPushBack: true,
    description:
      'A pretend scanner cloud for trying the flow: connect, see two sample scans, import one as an order. Hidden in production.',
    docsUrl: null,
  };

  /** Pushed designs (tests assert on this). */
  readonly pushed: { externalId: string; files: string[] }[] = [];

  constructor(
    private readonly enabled: boolean,
    private readonly webhookSecret: string,
  ) {}

  isConfigured(): boolean {
    return this.enabled;
  }

  async connectDirect(label: string | undefined): Promise<ConnectedAccount> {
    const id = `mock-${randomBytes(4).toString('hex')}`;
    return {
      externalAccountId: id,
      displayName: label?.trim() || 'Demo scanner account',
      credentials: { accessToken: `mock_${randomBytes(12).toString('hex')}`, state: { seq: 2 } },
      scopes: ['orders.read', 'files.read', 'designs.write'],
    };
  }

  static bump(creds: ConnectorCredentials, by = 1): ConnectorCredentials {
    const seq = Number(creds.state?.seq ?? 0) + by;
    return { ...creds, state: { ...creds.state, seq } };
  }

  order(account: string, i: number): ExternalOrder {
    const tooth = TEETH[(i - 1) % TEETH.length]!;
    const externalId = `MOCK-${account}-${i}`;
    return {
      externalId,
      patientRef: `Demo patient ${i}`,
      title: `Crown ${tooth} · ${FILES.length} files`,
      scannedAt: new Date(Date.UTC(2026, 11, 1) + i * 3_600_000),
      teeth: [tooth],
      caseTypeCode: 'CROWN',
      files: FILES.map((f) => ({
        externalFileId: `${externalId}/${f.suffix}`,
        name: `${externalId}-${f.suffix}`,
        kind: f.kind,
        sizeBytes: null,
      })),
    };
  }

  async listIncoming(ctx: ConnectionContext, limit: number): Promise<ListResult> {
    if (!ctx.credentials.accessToken?.startsWith('mock_')) throw new Error('mock token invalid');
    const seq = Number(ctx.credentials.state?.seq ?? 0);
    const after = ctx.cursor ? Number(ctx.cursor) : 0;
    const orders: ExternalOrder[] = [];
    for (let i = after + 1; i <= seq && orders.length < limit; i++)
      orders.push(this.order(ctx.externalAccountId, i));
    const last = after + orders.length;
    return { orders, cursor: String(last) };
  }

  async fetchFile(
    _ctx: ConnectionContext,
    _o: ExternalOrder,
    file: ExternalScanFile,
  ): Promise<FetchedFile> {
    const spec = FILES.find((f) => file.externalFileId.endsWith(f.suffix));
    const p = spec ? path.join(FIXTURES, spec.fixture) : '';
    const data = p && existsSync(p) ? readFileSync(p) : tinyStl();
    return { data, contentType: 'model/stl', fileName: file.name };
  }

  async pushDesign(
    _ctx: ConnectionContext,
    externalId: string,
    files: FetchedFile[],
  ): Promise<void> {
    this.pushed.push({ externalId, files: files.map((f) => f.fileName) });
  }

  sign(rawBody: string): string {
    return createHmac('sha256', this.webhookSecret).update(rawBody).digest('hex');
  }

  verifyWebhook(headers: Record<string, string | undefined>, rawBody: string): boolean {
    const got = Buffer.from(headers['x-mock-signature'] ?? '', 'utf8');
    const want = Buffer.from(this.sign(rawBody), 'utf8');
    return got.length === want.length && timingSafeEqual(got, want);
  }

  parseWebhook(body: unknown): WebhookEvent[] {
    const b = body as { accountId?: unknown; orderIds?: unknown };
    if (typeof b?.accountId !== 'string') return [];
    const ids = Array.isArray(b.orderIds)
      ? b.orderIds.filter((x): x is string => typeof x === 'string')
      : [];
    return [{ externalAccountId: b.accountId, externalIds: ids }];
  }
}
