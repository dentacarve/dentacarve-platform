/** Phase 4 (integrations-ai) unit tests: basic analyser, routing, OAuth2 helper, share-link fetch (SSRF), connectors. */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { SETTINGS } from '@dd/shared';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { kindForScanFile, ReauthRequiredError } from '../src/infra/scanners/connector';
import { MockScannerConnector, tinyStl } from '../src/infra/scanners/mock.connector';
import {
  buildAuthorizeUrl,
  ensureFreshToken,
  exchangeCode,
  pkcePair,
} from '../src/infra/scanners/oauth2';
import { PartnerStubConnector, PARTNER_INFO } from '../src/infra/scanners/partner-stubs';
import {
  directDownloadUrl,
  fetchShareLink,
  isPrivateAddress,
  ShareLinkError,
} from '../src/infra/scanners/share-link.connector';
import {
  analyzeStl,
  analyzeTriangles,
  guessUnits,
  jawFromName,
} from '../src/modules/scan-analysis/basic-analyzer';
import {
  estimateDesignerMinutes,
  firstSentence,
  suggestCaseType,
  summaryFor,
  verdictFor,
  worstVerdict,
} from '../src/modules/scan-analysis/routing';
import type { Tri, Vec3 } from '../src/modules/cases/stl';

const FIX = path.join(__dirname, '../prisma/fixtures');

/** Open grid surface n×n cells of size s (mm), optionally with cells removed (holes). */
function grid(n: number, s: number, holes: [number, number][] = []): Tri[] {
  const out: Tri[] = [];
  const skip = new Set(holes.map(([i, j]) => `${i},${j}`));
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      if (skip.has(`${i},${j}`)) continue;
      const p = (a: number, b: number): Vec3 => [
        a * s,
        b * s,
        Math.sin(a * 0.3) * Math.cos(b * 0.3) * s * 3,
      ];
      out.push([p(i, j), p(i + 1, j), p(i + 1, j + 1)], [p(i, j), p(i + 1, j + 1), p(i, j + 1)]);
    }
  return out;
}

describe('basic scan analyser (in-process fallback)', () => {
  it('clean dense open surface scores high, no holes', () => {
    const r = analyzeTriangles(grid(80, 0.4), 'LowerJaw.stl');
    expect(r.mesh.holes).toBe(0);
    expect(r.mesh.shells).toBe(1);
    expect(r.jaw.value).toBe('LOWER');
    expect(r.score).toBeGreaterThanOrEqual(95);
    expect(r.summary).toBe('Scan looks good.');
    expect(r.engine).toBe('in-process');
  });

  it('counts interior holes and explains them', () => {
    const r = analyzeTriangles(
      grid(80, 0.4, [
        [20, 20],
        [21, 20],
        [20, 21],
        [21, 21],
        [50, 50],
        [51, 50],
        [50, 51],
        [51, 51],
      ]),
      'scan.stl',
    );
    expect(r.mesh.holes).toBe(2);
    const holes = r.issues.find((i) => i.code === 'HOLES')!;
    expect(holes.message).toMatch(/^Scan has 2 holes/);
    expect(r.score).toBeLessThan(90);
  });

  it('flags non-manifold edges, degenerate faces, fragments, units and low resolution', () => {
    const base = grid(80, 0.4);
    const fin: Tri = [base[0]![0], base[0]![2], [0.2, 0, 5]]; // third face on an interior diagonal
    const degenerate: Tri = [
      [1, 1, 1],
      [1, 1, 1],
      [1, 1, 1],
    ];
    const frag: Tri[] = grid(1, 0.2).map((t) => t.map(([x, y, z]) => [x - 10, y - 10, z]) as Tri);
    const r = analyzeTriangles([...base, fin, degenerate, ...frag], 'x.stl');
    expect(r.mesh.nonManifoldEdges).toBeGreaterThanOrEqual(1);
    expect(r.mesh.degenerateFaces).toBe(1);
    expect(r.mesh.fragments).toBeGreaterThanOrEqual(1);
    const cm = analyzeTriangles(grid(150, 0.04), 'x.stl');
    expect(cm.units.guess).toBe('cm');
    expect(cm.issues.map((i) => i.code)).toContain('UNITS');
    const coarse = analyzeTriangles(grid(20, 3), 'x.stl');
    expect(coarse.issues.map((i) => i.code)).toEqual(
      expect.arrayContaining(['LOW_RESOLUTION', 'LOW_TRIANGLE_COUNT']),
    );
    expect(coarse.worst).toBe('error');
  });

  it('parses the repo fixtures (binary STL)', () => {
    const r = analyzeStl(
      readFileSync(path.join(FIX, 'sample-prep-scan.stl')),
      'sample-prep-scan.stl',
    );
    expect(r.mesh.triangles).toBeGreaterThan(500);
    expect(r.units.guess).toBe('mm');
    expect(analyzeStl(tinyStl(), 'x.stl').mesh.watertight).toBe(true);
  });

  it('unit + jaw helpers', () => {
    expect(guessUnits(65, 0.2).guess).toBe('mm');
    expect(guessUnits(0.065, 0.0002).guess).toBe('m');
    expect(jawFromName('Patient_UpperJaw.stl').value).toBe('UPPER');
    expect(jawFromName('bite-scan.ply').value).toBe('BOTH');
    expect(jawFromName('scan.stl').value).toBe('UNKNOWN');
  });
});

describe('routing (verdict, suggestion, designer minutes)', () => {
  const q = SETTINGS['scans.quality'].default;
  const routing = SETTINGS['ai.routing'].default;
  it('summary matches the verdict and keeps decimals intact', () => {
    const issues = [
      {
        severity: 'warn',
        message: 'Scan resolution is on the low side (average edge 0.89 mm). Send the full scan.',
      },
      { severity: 'info', message: 'Occlusal direction is uncertain.' },
    ];
    expect(firstSentence(issues[0]!.message)).toBe(
      'Scan resolution is on the low side (average edge 0.89 mm)',
    );
    expect(summaryFor('BLOCK', issues)).toBe(
      'Scan quality is too low — please send a rescan: Scan resolution is on the low side (average edge 0.89 mm).',
    );
    expect(summaryFor('WARN', issues)).toMatch(/^Scan has problems that may need a rescan: /);
    expect(summaryFor('OK', [])).toBe('Scan looks good.');
    expect(summaryFor(null, issues)).toBeNull();
  });
  it('verdict follows admin thresholds', () => {
    expect(verdictFor({ score: 90, issues: [] }, q)).toBe('OK');
    expect(verdictFor({ score: 60, issues: [] }, q)).toBe('WARN');
    expect(verdictFor({ score: 30, issues: [] }, q)).toBe('BLOCK');
    expect(verdictFor({ score: 90, issues: [{ code: 'HOLES', severity: 'error' }] }, q)).toBe(
      'WARN',
    );
    expect(
      verdictFor(
        { score: 90, issues: [{ code: 'HOLES', severity: 'error' }] },
        { ...q, blockOnErrorIssues: true },
      ),
    ).toBe('BLOCK');
    expect(worstVerdict(['OK', 'BLOCK', 'WARN'])).toBe('BLOCK');
    expect(worstVerdict([])).toBeNull();
  });
  it('suggests a case type and estimates minutes', () => {
    expect(suggestCaseType({ score: 90, issues: [] }, 'VENEER')).toBe('VENEER');
    expect(
      suggestCaseType({ score: 90, issues: [], scanType: 'FULL_ARCH', jaw: { value: 'BOTH' } }),
    ).toBe('NIGHT_GUARD');
    expect(suggestCaseType({ score: 90, issues: [] }, null, 3)).toBe('BRIDGE_UNIT');
    const clean = estimateDesignerMinutes('CROWN', 1, [{ score: 95, issues: [] }], routing, 75);
    expect(clean).toBe(25);
    const messy = estimateDesignerMinutes(
      'CROWN',
      2,
      [{ score: 50, issues: [{ code: 'HOLES', severity: 'warn', data: { holes: [{}, {}] } }] }],
      routing,
      75,
    );
    expect(messy).toBe(25 + 12 + 2 * 5 + 15);
  });
});

describe('OAuth2 helper (mocked HTTP)', () => {
  const cfg = {
    clientId: 'cid',
    clientSecret: 'sec',
    authUrl: 'https://auth.example/authorize',
    tokenUrl: 'https://auth.example/token',
    scopes: ['a', 'b'],
  };
  it('builds a PKCE authorize URL', () => {
    const { verifier, challenge } = pkcePair();
    expect(verifier.length).toBeGreaterThan(40);
    const u = new URL(buildAuthorizeUrl(cfg, 'st', 'https://api/cb', challenge));
    expect(u.searchParams.get('code_challenge_method')).toBe('S256');
    expect(u.searchParams.get('scope')).toBe('a b');
    expect(u.searchParams.get('state')).toBe('st');
  });
  it('exchanges a code and refreshes once for concurrent callers', async () => {
    const fetchMock = vi.fn(async (_u: unknown, init?: RequestInit) => {
      const body = new URLSearchParams(String(init?.body));
      if (body.get('grant_type') === 'authorization_code') {
        expect(body.get('code_verifier')).toBe('ver');
        return new Response(
          JSON.stringify({ access_token: 'A1', refresh_token: 'R1', expires_in: 3600 }),
        );
      }
      return new Response(JSON.stringify({ access_token: 'A2', expires_in: 3600 }));
    });
    const c = await exchangeCode(cfg, 'code', 'https://api/cb', 'ver', fetchMock as never);
    expect(c).toMatchObject({ accessToken: 'A1', refreshToken: 'R1' });
    expect(await ensureFreshToken(cfg, c, fetchMock as never)).toBe(c); // still valid
    const stale = { ...c, expiresAt: Date.now() + 10_000 }; // inside the 60 s margin
    const [x, y] = await Promise.all([
      ensureFreshToken(cfg, stale, fetchMock as never),
      ensureFreshToken(cfg, stale, fetchMock as never),
    ]);
    expect(x.accessToken).toBe('A2');
    expect(x.refreshToken).toBe('R1'); // kept when the server doesn't rotate it
    expect(y.accessToken).toBe('A2');
    expect(fetchMock).toHaveBeenCalledTimes(2); // 1 exchange + 1 shared refresh
  });
  it('invalid_grant means reconnect', async () => {
    const f = vi.fn(async () => new Response('{"error":"invalid_grant"}', { status: 400 }));
    await expect(
      ensureFreshToken(cfg, { refreshToken: 'r', expiresAt: 0 }, f as never),
    ).rejects.toBeInstanceOf(ReauthRequiredError);
  });
});

describe('connectors', () => {
  it('maps vendor file names to kinds', () => {
    expect(kindForScanFile('x-LowerJaw-prep.stl')).toBe('SCAN_PREP');
    expect(kindForScanFile('UpperJaw.stl', 'LOWER')).toBe('SCAN_OPPOSING');
    expect(kindForScanFile('Bite1.ply')).toBe('SCAN_BITE');
    expect(kindForScanFile('export.zip')).toBe('SCANNER_EXPORT_ZIP');
    expect(kindForScanFile('photo.JPG')).toBe('PHOTO');
    expect(kindForScanFile('arch.obj')).toBe('SCAN_ARCH');
  });

  it('mock connector lists from the cursor, bumps, verifies webhooks', async () => {
    const m = new MockScannerConnector(true, 'secret-123');
    const acc = await m.connectDirect('Demo');
    const ctx = {
      externalAccountId: acc.externalAccountId,
      credentials: acc.credentials,
      cursor: null,
    };
    const first = await m.listIncoming(ctx, 10);
    expect(first.orders).toHaveLength(2);
    expect((await m.listIncoming({ ...ctx, cursor: first.cursor }, 10)).orders).toHaveLength(0);
    const bumped = MockScannerConnector.bump(acc.credentials);
    const next = await m.listIncoming({ ...ctx, credentials: bumped, cursor: first.cursor }, 10);
    expect(next.orders.map((o) => o.externalId)).toEqual([`MOCK-${acc.externalAccountId}-3`]);
    const f = await m.fetchFile(ctx, first.orders[0]!, first.orders[0]!.files[0]!);
    expect(f.data.length).toBeGreaterThan(84);
    const raw = JSON.stringify({ accountId: acc.externalAccountId, orderIds: ['x'] });
    expect(m.verifyWebhook({ 'x-mock-signature': m.sign(raw) }, raw)).toBe(true);
    expect(m.verifyWebhook({ 'x-mock-signature': 'nope' }, raw)).toBe(false);
    expect(m.parseWebhook(JSON.parse(raw))).toEqual([
      { externalAccountId: acc.externalAccountId, externalIds: ['x'] },
    ]);
  });

  it('partner stubs refuse honestly until configured', async () => {
    const s = new PartnerStubConnector(PARTNER_INFO.THREESHAPE, {}, ['openid']);
    expect(s.isConfigured()).toBe(false);
    await expect(
      s.listIncoming({ externalAccountId: 'x', credentials: {}, cursor: null }),
    ).rejects.toThrow(/partner access required/);
    expect(() => s.authorizeUrl('s', 'https://cb', 'c')).toThrow(/partner access required/);
    const configured = new PartnerStubConnector(
      PARTNER_INFO.MEDIT,
      {
        clientId: 'id',
        tokenUrl: 'https://t',
        authUrl: 'https://a/authorize',
        apiUrl: 'https://api',
      },
      ['openid'],
    );
    expect(configured.isConfigured()).toBe(true);
    expect(configured.authorizeUrl('s', 'https://cb', 'c')).toMatch(/^https:\/\/a\/authorize\?/);
  });
});

describe('share-link fetch', () => {
  let srv: Server;
  let base: string;
  beforeAll(async () => {
    srv = createServer((req, res) => {
      if (req.url === '/scan.stl') {
        res.writeHead(200, {
          'content-type': 'model/stl',
          'content-disposition': 'attachment; filename="Upper Jaw.stl"',
        });
        res.end(tinyStl());
      } else if (req.url === '/redirect') {
        res.writeHead(302, { location: '/scan.stl' });
        res.end();
      } else if (req.url === '/page') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end('<html></html>');
      } else if (req.url === '/big') {
        res.writeHead(200, { 'content-type': 'application/octet-stream' });
        res.end(Buffer.alloc(5000));
      } else {
        res.writeHead(403);
        res.end();
      }
    });
    await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
    base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
  });
  afterAll(() => srv.close());

  const dev = { production: false, maxBytes: 1_000_000 };
  it('downloads (following redirects) and names the file', async () => {
    const f = await fetchShareLink(`${base}/redirect`, dev);
    expect(f.fileName).toBe('Upper Jaw.stl');
    expect(f.data.length).toBe(tinyStl().length);
  });
  it('refuses HTML pages, expired links and oversize files', async () => {
    await expect(fetchShareLink(`${base}/page`, dev)).rejects.toThrow(/web page/);
    await expect(fetchShareLink(`${base}/nope`, dev)).rejects.toThrow(/login or has expired/);
    await expect(fetchShareLink(`${base}/big`, { ...dev, maxBytes: 100 })).rejects.toThrow(
      /larger/,
    );
  });
  it('production: https only, no private addresses', async () => {
    await expect(
      fetchShareLink(`${base}/scan.stl`, { ...dev, production: true }),
    ).rejects.toBeInstanceOf(ShareLinkError);
    await expect(
      fetchShareLink('https://internal.example/scan.stl', {
        ...dev,
        production: true,
        resolve: async () => ['10.0.0.5'],
      }),
    ).rejects.toThrow(/private network/);
    expect(isPrivateAddress('169.254.169.254')).toBe(true);
    expect(isPrivateAddress('::ffff:127.0.0.1')).toBe(true);
    expect(isPrivateAddress('8.8.8.8')).toBe(false);
  });
  it('rewrites Dropbox / Drive share pages to direct downloads', () => {
    expect(directDownloadUrl('https://www.dropbox.com/s/abc/scan.stl?dl=0')).toBe(
      'https://www.dropbox.com/s/abc/scan.stl?dl=1',
    );
    expect(directDownloadUrl('https://drive.google.com/file/d/XYZ/view?usp=sharing')).toBe(
      'https://drive.google.com/uc?export=download&id=XYZ',
    );
  });
});
