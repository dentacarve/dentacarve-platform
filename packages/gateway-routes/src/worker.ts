/**
 * Cloudflare Worker in front of the API (api.<domain>).
 *  - routes /v1/* to ORIGIN_URL (change one env var to move Vercel -> AWS)
 *  - adds / forwards x-request-id
 *  - basic rate-limit hook (Workers Rate Limiting binding if configured)
 *  - rejects unknown paths and oversized bodies at the edge
 */
import { findRoute, type GatewayRoute } from './routes';

export interface RateLimitBinding {
  limit(opts: { key: string }): Promise<{ success: boolean }>;
}

export interface Env {
  ORIGIN_URL: string;
  /** Optional Workers Rate Limiting binding (wrangler.toml [[unsafe.bindings]] type = "ratelimit"). */
  RATE_LIMITER?: RateLimitBinding;
  /** Shared secret so the origin can reject traffic that bypassed the gateway. */
  GATEWAY_SECRET?: string;
}

const REQUEST_ID = 'x-request-id';

function errorResponse(
  status: number,
  code: string,
  message: string,
  requestId: string,
  extra: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify({ error: { code, message, requestId } }), {
    status,
    headers: { 'content-type': 'application/json', [REQUEST_ID]: requestId, ...extra },
  });
}

function rateLimitKey(route: GatewayRoute, req: Request, path: string): string {
  const ip = req.headers.get('cf-connecting-ip') ?? 'unknown';
  switch (route.rateLimit?.key) {
    case 'token': {
      const auth = req.headers.get('authorization');
      return auth ? `t:${auth.slice(-24)}` : `ip:${ip}`;
    }
    case 'ip_path':
      return `ip:${ip}:${path}`;
    default:
      return `ip:${ip}`;
  }
}

/** Hook point for rate limiting; returns true when the request may proceed. */
export async function checkRateLimit(
  env: Env,
  route: GatewayRoute,
  req: Request,
  path: string,
): Promise<boolean> {
  if (!route.rateLimit || !env.RATE_LIMITER) return true;
  try {
    const { success } = await env.RATE_LIMITER.limit({
      key: `${route.path}|${rateLimitKey(route, req, path)}`,
    });
    return success;
  } catch {
    return true; // fail open: the API keeps its own per-identifier limits
  }
}

export async function handle(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  const incoming = req.headers.get(REQUEST_ID);
  const requestId = incoming && /^[\w-]{8,128}$/.test(incoming) ? incoming : crypto.randomUUID();

  const route = findRoute(req.method, url.pathname);
  if (!route) return errorResponse(404, 'NOT_FOUND', 'No such route', requestId);

  const len = Number(req.headers.get('content-length') ?? '0');
  if (len > route.maxBodyBytes)
    return errorResponse(413, 'BAD_REQUEST', 'Request body too large', requestId);

  if (!(await checkRateLimit(env, route, req, url.pathname))) {
    return errorResponse(429, 'RATE_LIMITED', 'Too many requests', requestId, {
      'retry-after': String(route.rateLimit?.windowSeconds ?? 60),
    });
  }

  if (!env.ORIGIN_URL)
    return errorResponse(503, 'SERVICE_UNAVAILABLE', 'Gateway origin not configured', requestId);
  const origin = new URL(env.ORIGIN_URL);
  const target = new URL(url.pathname + url.search, origin);

  const headers = new Headers(req.headers);
  headers.set(REQUEST_ID, requestId);
  headers.set('x-forwarded-host', url.host);
  headers.set('x-forwarded-proto', url.protocol.replace(':', ''));
  const ip = req.headers.get('cf-connecting-ip');
  if (ip) headers.set('x-forwarded-for', ip);
  if (env.GATEWAY_SECRET) headers.set('x-gateway-secret', env.GATEWAY_SECRET);
  headers.delete('host');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), route.timeoutMs);
  try {
    const res = await fetch(target.toString(), {
      method: req.method,
      headers,
      body: req.method === 'GET' || req.method === 'HEAD' ? undefined : req.body,
      redirect: 'manual',
      signal: controller.signal,
    });
    const out = new Response(res.body, res);
    out.headers.set(REQUEST_ID, requestId);
    return out;
  } catch {
    return errorResponse(502, 'SERVICE_UNAVAILABLE', 'Upstream unavailable', requestId);
  } finally {
    clearTimeout(timer);
  }
}

export default {
  fetch: (req: Request, env: Env): Promise<Response> => handle(req, env),
};
