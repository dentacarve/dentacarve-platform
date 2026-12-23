# @dd/gateway-routes

Every client (mobile, web) talks only to `api.<domain>`. That host is a thin
gateway; the origin behind it can move without touching the apps.

- `src/routes.ts` — **neutral** route config (path, methods, backend, timeout,
  rate-limit policy, max body). No vendor fields. This is the source of truth.
- `src/worker.ts` — Cloudflare Worker (today): proxies `/v1/*` to `ORIGIN_URL`,
  adds/forwards `x-request-id`, calls a rate-limit hook (Workers Rate Limiting
  binding `RATE_LIMITER` when configured; fails open because the API also
  rate-limits per identifier), rejects unknown paths and oversized bodies.
- `src/krakend.ts`: the generator that turns the neutral routes and the API route manifest into a KrakenD v3 `krakend.json` (one explicit endpoint per API route and method; CE has no wildcards).
- `generated/api-routes.json`: every live API route, exported from the Express router by `pnpm --filter @dd/api gateway:routes`. That command also rewrites `infra/krakend/krakend.json`.

## Run

```bash
pnpm --filter @dd/gateway-routes test           # route matching + worker tests
cp wrangler.toml.example wrangler.toml          # once
cp .dev.vars.example .dev.vars
pnpm --filter @dd/gateway-routes dev:worker          # wrangler dev (needs `pnpm add -D wrangler` + Cloudflare login)
pnpm --filter @dd/api gateway:routes                 # refresh manifest + infra/krakend/krakend.json after adding endpoints
pnpm --filter @dd/gateway-routes krakend --stdout    # print it (ORIGIN_URL / GATEWAY_SECRET come from env at runtime)
```

## KrakenD on AWS

See `docs/AWS-MIGRATION.md` for the full migration and cut-over. `test/krakend.test.ts` fails if any API route is missing from the config, if two endpoints collide, or if the committed `krakend.json` is stale.

Wrangler is intentionally not a dependency (heavy); add it when deploying.
