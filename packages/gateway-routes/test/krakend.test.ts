/**
 * KrakenD migration kit: the generated config must cover every API operation
 * in the manifest, keep each route's neutral policy, and be loadable by
 * KrakenD's router (no duplicate or conflicting endpoints).
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  type ApiRoute,
  buildEndpoints,
  findRoute,
  routes,
  samplePath,
  toKrakend,
  toKrakendPath,
} from '../src';

const manifest = (
  JSON.parse(readFileSync(path.join(__dirname, '../generated/api-routes.json'), 'utf8')) as {
    routes: ApiRoute[];
  }
).routes;
const committed = JSON.parse(
  readFileSync(path.join(__dirname, '../../../infra/krakend/krakend.json'), 'utf8'),
) as { endpoints: { endpoint: string; method: string; backend: { url_pattern: string }[] }[] };

describe('KrakenD generator', () => {
  it('renames params by position so the router never sees conflicting names', () => {
    expect(toKrakendPath('/v1/cases/:id/files/:fileId')).toBe('/v1/cases/{p2}/files/{p4}');
    expect(toKrakendPath('/v1/cases/:caseId')).toBe('/v1/cases/{p2}');
    expect(samplePath('/v1/cases/:id/files/:fileId')).toBe('/v1/cases/x/files/x');
  });

  it('the manifest is non-trivial', () => {
    expect(manifest.length).toBeGreaterThan(50);
  });

  it('covers every API operation in the manifest with exactly one endpoint', () => {
    const eps = buildEndpoints(manifest);
    const keys = eps.map((e) => `${e.method} ${e.endpoint}`);
    expect(new Set(keys).size).toBe(keys.length); // no duplicates
    for (const r of manifest) expect(keys).toContain(`${r.method} ${toKrakendPath(r.path)}`);
    expect(eps.length).toBe(new Set(manifest.map((r) => `${r.method} ${r.path}`)).size);
  });

  it('keeps the first-match neutral policy (timeout, rate limit) per endpoint', () => {
    const eps = buildEndpoints(manifest);
    for (const e of eps) {
      const policy = findRoute(e.method, samplePath(e.endpoint.replace(/\{p\d+\}/g, ':p')))!;
      expect(e['@policy']).toBe(policy.path);
      expect(e.timeout).toBe(`${policy.timeoutMs}ms`);
      const rl = e.extra_config?.['qos/ratelimit/router'] as
        { client_max_rate: number } | undefined;
      expect(rl?.client_max_rate).toBe(policy.rateLimit?.limit);
      expect(e.backend).toHaveLength(1);
      expect(e.backend[0]!.url_pattern).toBe(e.endpoint); // origin sees the original path
      expect(e.output_encoding).toBe('no-op');
    }
    const otp = eps.find((e) => e.endpoint === '/v1/auth/otp/send');
    expect(otp?.['@policy']).toBe('/v1/auth/otp/*');
    const hook = eps.find((e) => e.endpoint.startsWith('/v1/payments/webhooks/'));
    expect(hook?.['@policy']).toBe('/v1/payments/webhooks/*');
    expect(hook?.extra_config).toBeUndefined();
  });

  it('every neutral route except the catch-all fallbacks is exercised by a real endpoint', () => {
    const used = new Set(buildEndpoints(manifest).map((e) => e['@policy']));
    const unused = routes.filter((r) => !used.has(r.path)).map((r) => r.path);
    // /v1/webhooks/* is reserved for future providers mounted at the root.
    expect(unused.filter((p) => p !== '/v1/webhooks/*')).toEqual([]);
  });

  it('refuses API operations that no neutral route covers', () => {
    expect(() => buildEndpoints([{ method: 'GET', path: '/v2/new' }])).toThrow(
      /No gateway route covers/,
    );
  });

  it('builds a full config with env-driven origin, gateway secret and CORS', () => {
    const k = toKrakend(
      { corsOrigins: ['https://app.example.com'], gatewaySecretFromEnv: true },
      manifest,
    ) as {
      version: number;
      extra_config: Record<string, unknown>;
      endpoints: { backend: { host: string[]; extra_config?: Record<string, unknown> }[] }[];
    };
    expect(k.version).toBe(3);
    expect(k.extra_config['security/cors']).toMatchObject({
      allow_origins: ['https://app.example.com'],
    });
    const b = k.endpoints[0]!.backend[0]!;
    expect(b.host).toEqual(['{{ env `ORIGIN_URL` }}']);
    expect(JSON.stringify(b.extra_config)).toContain('X-Gateway-Secret');
    expect(JSON.stringify(k)).not.toContain('@policy');
    expect(JSON.stringify(k)).not.toContain('\\"'); // Go templates can't parse escaped quotes
  });

  it('the committed infra/krakend/krakend.json is up to date with the manifest', () => {
    const want = buildEndpoints(manifest)
      .map((e) => `${e.method} ${e.endpoint}`)
      .sort();
    const have = committed.endpoints.map((e) => `${e.method} ${e.endpoint}`).sort();
    expect(have, 'Run: pnpm --filter @dd/gateway-routes krakend').toEqual(want);
  });
});
