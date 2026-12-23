/**
 * Gateway route manifest (Phase 4, KrakenD migration kit). Boots the real app,
 * reads every route from the Express router and checks that
 * packages/gateway-routes/generated/api-routes.json lists them all, so the
 * generated krakend.json never silently drops an endpoint.
 *
 * Refresh after adding endpoints:  pnpm --filter @dd/api gateway:routes
 * Strict (fails) in CI or with GATEWAY_MANIFEST_STRICT=true; otherwise warns,
 * so parallel feature work isn't blocked locally.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildEndpoints, type ApiRoute } from '@dd/gateway-routes';
import { type Harness, startApp, TEST_DB } from './harness';

const MANIFEST = path.resolve(
  __dirname,
  '../../../../packages/gateway-routes/generated/api-routes.json',
);
const METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);
const suite = TEST_DB ? describe : describe.skip;

interface Layer {
  route?: { path: string | string[]; methods: Record<string, boolean> };
}

export function liveRoutes(h: Harness): ApiRoute[] {
  const express = h.app.getHttpAdapter().getInstance() as { _router: { stack: Layer[] } };
  const out = new Map<string, ApiRoute>();
  for (const layer of express._router.stack) {
    if (!layer.route) continue;
    const paths = Array.isArray(layer.route.path) ? layer.route.path : [layer.route.path];
    for (const p of paths) {
      if (!p.startsWith('/v1/')) continue; // Swagger UI (/docs) is dev-only and never exposed
      for (const [m, on] of Object.entries(layer.route.methods)) {
        const method = m.toUpperCase();
        if (on && METHODS.has(method))
          out.set(`${method} ${p}`, { method: method as ApiRoute['method'], path: p });
      }
    }
  }
  return [...out.values()].sort(
    (a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method),
  );
}

suite('gateway route manifest (KrakenD)', () => {
  let h: Harness;
  beforeAll(async () => {
    h = await startApp();
  });
  afterAll(async () => {
    await h?.close();
  });

  it('lists every live API route, and every route has a KrakenD endpoint', () => {
    const live = liveRoutes(h);
    expect(live.length).toBeGreaterThan(50);
    if (process.env.UPDATE_GATEWAY_MANIFEST === 'true') {
      writeFileSync(MANIFEST, JSON.stringify({ routes: live }, null, 2) + '\n');
    }
    // Every live operation must be covered by a neutral policy (throws otherwise).
    expect(buildEndpoints(live).length).toBe(live.length);

    const manifest = (JSON.parse(readFileSync(MANIFEST, 'utf8')) as { routes: ApiRoute[] }).routes;
    const have = new Set(manifest.map((r) => `${r.method} ${r.path}`));
    const missing = live
      .filter((r) => !have.has(`${r.method} ${r.path}`))
      .map((r) => `${r.method} ${r.path}`);
    const strict = process.env.CI === 'true' || process.env.GATEWAY_MANIFEST_STRICT === 'true';
    if (missing.length && !strict)
      console.warn(
        `[gateway] api-routes.json is stale (${missing.length} new routes). Run: pnpm --filter @dd/api gateway:routes`,
      );
    else expect(missing, 'Run: pnpm --filter @dd/api gateway:routes').toEqual([]);
  });
});
