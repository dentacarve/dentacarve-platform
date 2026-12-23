/**
 * Translate the neutral routes into a KrakenD CE v2 (config `version: 3`)
 * `krakend.json` for the AWS move.
 *
 * Why the API route manifest: KrakenD CE has no `/*` wildcard endpoints
 * (that is an Enterprise feature), so every API operation becomes one explicit
 * endpoint. The manifest (`generated/api-routes.json`, exported from the live
 * Nest router by `pnpm --filter @dd/api gateway:routes`) lists them; each one
 * takes its policy (timeout, rate limit, cache) from the FIRST matching
 * neutral route — the same first-match rule the Cloudflare Worker uses.
 *
 * Path parameters are renamed by position (`/v1/cases/:id/files/:fileId` ->
 * `/v1/cases/{p2}/files/{p4}`) because KrakenD's router (gin/httprouter)
 * panics when two routes use different names for a parameter in the same
 * position. The backend gets the same placeholders, so the origin sees the
 * exact original path.
 *
 * Run: pnpm --filter @dd/gateway-routes krakend   (writes infra/krakend/krakend.json)
 */
import { backends, findRoute, type GatewayRoute, type Method, routes } from './routes';

export interface ApiRoute {
  method: Method;
  /** Express-style path, e.g. /v1/cases/:id */
  path: string;
}

export interface KrakendOptions {
  /** Origin base URL. Default: KrakenD flexible-config env lookup of ORIGIN_URL. */
  originUrl?: string;
  /** Browser origins for `security/cors` (the API also checks CORS). */
  corsOrigins?: string[];
  /**
   * Emit the X-Gateway-Secret header from the GATEWAY_SECRET env var (flexible
   * config, FC_ENABLE=1). The origin rejects traffic without it when set.
   */
  gatewaySecretFromEnv?: boolean;
}

export interface KrakendEndpoint {
  endpoint: string;
  method: Exclude<Method, 'OPTIONS'>;
  timeout: string;
  cache_ttl?: string;
  output_encoding: 'no-op';
  input_headers: string[];
  input_query_strings: string[];
  extra_config?: Record<string, unknown>;
  backend: {
    host: string[];
    url_pattern: string;
    encoding: 'no-op';
    method: Exclude<Method, 'OPTIONS'>;
    extra_config?: Record<string, unknown>;
  }[];
  /** Not part of KrakenD's schema; stripped by `toKrakend`. Used by tests and docs. */
  '@policy'?: string;
}

/**
 * Flexible-config (FC_ENABLE=1) env lookups. Go raw-string backticks, not
 * quotes: JSON would escape quotes to \" which the Go template parser rejects.
 */
export const ENV_ORIGIN = '{{ env `ORIGIN_URL` }}';
export const ENV_GATEWAY_SECRET = '{{ env `GATEWAY_SECRET` }}';

/** `/v1/cases/:id/files/:fileId` -> `/v1/cases/{p2}/files/{p4}` (positional names). */
export function toKrakendPath(expressPath: string): string {
  return expressPath
    .split('/')
    .map((seg, i) => (seg.startsWith(':') ? `{p${i - 1}}` : seg))
    .join('/');
}

/** A concrete sample path for policy matching (`:id` -> `x`). */
export function samplePath(expressPath: string): string {
  return expressPath.replace(/:[A-Za-z0-9_]+/g, 'x');
}

function rateLimit(r: GatewayRoute): Record<string, unknown> | undefined {
  if (!r.rateLimit) return undefined;
  return {
    'qos/ratelimit/router': {
      client_max_rate: r.rateLimit.limit,
      every: `${r.rateLimit.windowSeconds}s`,
      // 'ip' and 'ip_path' are both per client IP; KrakenD buckets are per endpoint already.
      strategy: r.rateLimit.key === 'token' ? 'header' : 'ip',
      ...(r.rateLimit.key === 'token' ? { key: 'Authorization' } : {}),
    },
  };
}

/** One explicit endpoint per API operation, each with its neutral policy. Throws on uncovered routes. */
export function buildEndpoints(
  apiRoutes: ApiRoute[],
  opts: KrakendOptions = {},
): KrakendEndpoint[] {
  const host = opts.originUrl ?? ENV_ORIGIN;
  const seen = new Set<string>();
  const out: KrakendEndpoint[] = [];
  const uncovered: string[] = [];
  const sorted = [...apiRoutes].sort(
    (a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method),
  );
  for (const r of sorted) {
    if (r.method === 'OPTIONS') continue; // preflight answered by security/cors
    const policy = findRoute(r.method, samplePath(r.path));
    if (!policy) {
      uncovered.push(`${r.method} ${r.path}`);
      continue;
    }
    const endpoint = toKrakendPath(r.path);
    const key = `${r.method} ${endpoint}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const method = r.method;
    out.push({
      endpoint,
      method,
      timeout: `${policy.timeoutMs}ms`,
      ...(policy.cacheSeconds ? { cache_ttl: `${policy.cacheSeconds}s` } : {}),
      output_encoding: 'no-op',
      // Pass-through: Authorization, x-org-id, idempotency-key, webhook signatures, x-request-id…
      input_headers: ['*'],
      input_query_strings: ['*'],
      ...(rateLimit(policy) ? { extra_config: rateLimit(policy) } : {}),
      backend: [
        {
          host: [host],
          url_pattern: `${backends[policy.backend].pathPrefix}${endpoint}`,
          encoding: 'no-op',
          method,
          ...(opts.gatewaySecretFromEnv
            ? {
                extra_config: {
                  'modifier/martian': {
                    'header.Modifier': {
                      scope: ['request'],
                      name: 'X-Gateway-Secret',
                      value: ENV_GATEWAY_SECRET,
                    },
                  },
                },
              }
            : {}),
        },
      ],
      '@policy': policy.path,
    });
  }
  if (uncovered.length > 0)
    throw new Error(
      `No gateway route covers these API operations (add them to packages/gateway-routes/src/routes.ts):\n  ${uncovered.join('\n  ')}`,
    );
  return out;
}

/** Full krakend.json. Without a manifest, falls back to one endpoint per neutral route (skeleton). */
export function toKrakend(
  originOrOpts: string | KrakendOptions = {},
  apiRoutes?: ApiRoute[],
): Record<string, unknown> {
  const opts: KrakendOptions =
    typeof originOrOpts === 'string' ? { originUrl: originOrOpts } : originOrOpts;
  const manifest =
    apiRoutes ??
    routes.flatMap((r) =>
      r.methods.map((method) => ({
        method,
        path: r.path.endsWith('/*') ? `${r.path.slice(0, -2)}/:rest` : r.path,
      })),
    );
  const endpoints = buildEndpoints(manifest, opts).map((e) => {
    const copy = { ...e };
    delete copy['@policy'];
    return copy;
  });
  return {
    $schema: 'https://www.krakend.io/schema/v2.7/krakend.json',
    version: 3,
    name: 'dentaforge-gateway',
    port: 8080,
    timeout: '30s',
    // KrakenD answers its own liveness on /__health (ALB target-group health check).
    extra_config: {
      'telemetry/logging': { level: 'INFO', stdout: true, prefix: '[KRAKEND]' },
      router: { return_error_msg: false, auto_options: true },
      ...(opts.corsOrigins && opts.corsOrigins.length > 0
        ? {
            'security/cors': {
              allow_origins: opts.corsOrigins,
              allow_methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'],
              allow_headers: [
                'Authorization',
                'Content-Type',
                'x-org-id',
                'x-request-id',
                'idempotency-key',
              ],
              expose_headers: ['x-request-id', 'retry-after'],
              allow_credentials: true,
              max_age: '10m',
            },
          }
        : {}),
    },
    endpoints,
  };
}
