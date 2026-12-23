/**
 * Neutral gateway route config. This is the single description of what the
 * edge exposes; it is consumed by the Cloudflare Worker today and translated
 * to KrakenD `endpoints[]` JSON later (scripts/to-krakend.ts).
 *
 * Keep it declarative: no Cloudflare- or KrakenD-specific fields here.
 */
export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'OPTIONS';

export interface RateLimitPolicy {
  /** Bucket key: per client IP, per bearer token, or per IP+path. */
  key: 'ip' | 'token' | 'ip_path';
  /** Requests allowed per window. */
  limit: number;
  windowSeconds: number;
}

export interface GatewayRoute {
  /** Path pattern; `*` matches the rest of the path. */
  path: string;
  methods: Method[];
  /** Named backend from `backends`. */
  backend: keyof typeof backends;
  timeoutMs: number;
  rateLimit?: RateLimitPolicy;
  /** Max request body size accepted at the edge (files never pass through the API). */
  maxBodyBytes: number;
  /** Cache at the edge (only for anonymous, public GETs). */
  cacheSeconds?: number;
  description: string;
}

export const backends = {
  /** The NestJS API. ORIGIN_URL env var (Vercel today, AWS later). */
  api: { envVar: 'ORIGIN_URL', pathPrefix: '' },
} as const;

const ALL: Method[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'];

/** Order matters: first match wins. */
export const routes: GatewayRoute[] = [
  {
    path: '/v1/health',
    methods: ['GET'],
    backend: 'api',
    timeoutMs: 5_000,
    maxBodyBytes: 0,
    description:
      'Health check (DB ping). Do not point frequent uptime monitors at it — it wakes Neon.',
  },
  {
    path: '/v1/auth/otp/*',
    methods: ['POST', 'OPTIONS'],
    backend: 'api',
    timeoutMs: 10_000,
    maxBodyBytes: 4 * 1024,
    rateLimit: { key: 'ip', limit: 20, windowSeconds: 60 },
    description: 'OTP send/verify. Edge limit per IP on top of the API per-identifier limits.',
  },
  {
    path: '/v1/auth/*',
    methods: ['POST', 'OPTIONS'],
    backend: 'api',
    timeoutMs: 10_000,
    maxBodyBytes: 4 * 1024,
    rateLimit: { key: 'ip', limit: 60, windowSeconds: 60 },
    description: 'Refresh / logout.',
  },
  {
    path: '/v1/payments/webhooks/*',
    methods: ['POST'],
    backend: 'api',
    timeoutMs: 20_000,
    maxBodyBytes: 256 * 1024,
    description:
      'Payment provider webhooks as mounted by the API (Razorpay, Stripe). Raw body passes through untouched; no token rate limit (providers send no Authorization).',
  },
  {
    path: '/v1/webhooks/*',
    // GET: Meta's WhatsApp verify-token handshake (Phase 4).
    methods: ['GET', 'POST'],
    backend: 'api',
    timeoutMs: 20_000,
    maxBodyBytes: 256 * 1024,
    description:
      'Provider webhooks incl. WhatsApp (GET verify handshake; POST signature verified by the API on the raw body).',
  },
  {
    path: '/v1/*',
    methods: ALL,
    backend: 'api',
    timeoutMs: 30_000,
    maxBodyBytes: 1024 * 1024,
    rateLimit: { key: 'token', limit: 300, windowSeconds: 60 },
    description: 'All other API routes.',
  },
];

export function matchPath(pattern: string, path: string): boolean {
  if (pattern.endsWith('/*')) {
    const prefix = pattern.slice(0, -2);
    return path === prefix || path.startsWith(`${prefix}/`);
  }
  return pattern === path;
}

export function findRoute(method: string, path: string): GatewayRoute | undefined {
  return routes.find(
    (r) => matchPath(r.path, path) && r.methods.includes(method.toUpperCase() as Method),
  );
}
