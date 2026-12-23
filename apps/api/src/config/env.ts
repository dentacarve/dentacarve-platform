/**
 * Environment config, validated with Zod at boot. The app refuses to start
 * with invalid config (fail fast) and never logs secret values.
 */
import { z } from 'zod';

const bool = z
  .enum(['true', 'false', '1', '0', ''])
  .optional()
  .transform((v) => v === 'true' || v === '1');

const optionalString = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() !== '' ? v.trim() : undefined));

export const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    APP_VERSION: z.string().default('0.0.0-dev'),
    LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
    CORS_ORIGINS: z
      .string()
      .default('')
      .transform((s) =>
        s
          .split(',')
          .map((o) => o.trim())
          .filter(Boolean),
      ),
    JWT_ACCESS_SECRET: optionalString,
    JWT_REFRESH_SECRET: optionalString,
    /** Key id stamped in the access-token header (rotation: new kid + secret, old moved to PREVIOUS). */
    JWT_ACCESS_KID: z
      .string()
      .regex(/^[A-Za-z0-9_-]{1,32}$/)
      .default('k1'),
    /** Retired access-token keys still accepted until their tokens expire: "kid:secret,kid:secret". */
    JWT_ACCESS_PREVIOUS_KEYS: optionalString,
    /**
     * App-level envelope encryption for PHI columns (patient reference, Rx notes):
     * "kid:base64(32 bytes)[,kid:base64…]" — the first key encrypts, all keys decrypt.
     * Dev/test fall back to a fixed local key; production requires a real one.
     */
    DATA_ENCRYPTION_KEYS: optionalString,
    /** HMAC key for searchable blind indexes of encrypted columns (exact match only). */
    BLIND_INDEX_KEY: optionalString,
    /** Alert e-mail recipients (comma separated). Empty: platform users with monitoring.manage. */
    ALERT_EMAILS: z
      .string()
      .default('')
      .transform((s) =>
        s
          .split(',')
          .map((o) => o.trim().toLowerCase())
          .filter(Boolean),
      ),
    ENABLE_DEV_OTP: bool,
    MSG91_AUTH_KEY: optionalString,
    MSG91_OTP_TEMPLATE_ID: optionalString,
    RESEND_API_KEY: optionalString,
    EMAIL_FROM: z.string().default('DentaCarve <no-reply@example.com>'),
    /** Where a reply to an automatic email goes; the no-reply sender has no mailbox. */
    EMAIL_REPLY_TO: z.string().default('dentacarve@gmail.com'),
    R2_ACCOUNT_ID: optionalString,
    R2_ACCESS_KEY_ID: optionalString,
    R2_SECRET_ACCESS_KEY: optionalString,
    R2_BUCKET: optionalString,
    S3_ENDPOINT: optionalString,
    /** Signing region for S3_ENDPOINT with the r2 driver (R2 itself uses 'auto'). */
    S3_REGION: optionalString,
    RAZORPAY_KEY_ID: optionalString,
    RAZORPAY_KEY_SECRET: optionalString,
    RAZORPAY_WEBHOOK_SECRET: optionalString,
    /** Base URL clients use to reach this API (local storage upload/download links). Defaults to the request origin. */
    PUBLIC_API_URL: optionalString,
    /** local | r2 | s3. Default: r2 when R2_* keys are set, s3 when S3_BUCKET is set, else local (non-production only). */
    STORAGE_DRIVER: z.enum(['local', 'r2', 's3']).optional(),
    // ── Phase 4: reports-infra (AWS adapters, all env-selected) ──
    /** AWS region for S3 / SQS / SES (credentials: default AWS chain, i.e. the ECS task role). */
    AWS_REGION: optionalString,
    /** Private S3 bucket (STORAGE_DRIVER=s3). */
    S3_BUCKET: optionalString,
    /** postgres (default) | sqs. */
    JOB_QUEUE_DRIVER: z.enum(['postgres', 'sqs']).default('postgres'),
    SQS_QUEUE_URL: optionalString,
    /** Dead-letter queue (also wire it as the main queue's redrive target). */
    SQS_DLQ_URL: optionalString,
    /** resend | ses | log. Default: resend when RESEND_API_KEY is set, else log. */
    EMAIL_PROVIDER: z.enum(['resend', 'ses', 'log']).optional(),
    SES_CONFIGURATION_SET: optionalString,
    LOCAL_STORAGE_DIR: z.string().default('.data/uploads'),
    /** Signs local-storage URLs; dev fallback derived from JWT_ACCESS_SECRET. */
    FILE_URL_SECRET: optionalString,
    /** Firebase service account JSON (one line). Absent => push is log-only. */
    FIREBASE_SERVICE_ACCOUNT_JSON: optionalString,
    /**
     * Force one provider for every new payment (test | razorpay | stripe | bank_transfer).
     * Unset: the payments.routing setting picks per currency/country; TEST stands in locally.
     */
    PAYMENT_PROVIDER: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
      z.enum(['test', 'razorpay', 'stripe', 'bank_transfer']).optional(),
    ),
    // ── Phase 4: payments-messaging ──
    /** Stripe secret key (sk_test_… / sk_live_…). Unset: Stripe off (TEST simulates it locally). */
    STRIPE_SECRET_KEY: optionalString,
    /** Stripe publishable key (pk_…), passed to clients. */
    STRIPE_PUBLISHABLE_KEY: optionalString,
    /** Signing secret of the Stripe webhook endpoint (whsec_…). */
    STRIPE_WEBHOOK_SECRET: optionalString,
    /** Customer web app base URL (Stripe return URLs, WhatsApp deep links). */
    PUBLIC_WEB_URL: z.string().default('http://localhost:3000'),
    /** Meta WhatsApp Cloud API: permanent/system-user access token. Unset: log-only WhatsApp. */
    WHATSAPP_ACCESS_TOKEN: optionalString,
    /** Sending phone number id (not the phone number). */
    WHATSAPP_PHONE_NUMBER_ID: optionalString,
    /** App secret: verifies X-Hub-Signature-256 on inbound webhooks. */
    WHATSAPP_APP_SECRET: optionalString,
    /** Token Meta echoes on the GET verification handshake. */
    WHATSAPP_VERIFY_TOKEN: optionalString,
    WHATSAPP_API_VERSION: z.string().default('v21.0'),
    /** Razorpay account supports international cards: allow non-INR orders. */
    RAZORPAY_INTERNATIONAL: bool,
    CRON_SECRET: optionalString,
    /** Release pipeline (GitHub Actions): publish app updates and record store builds, nothing else. */
    RELEASE_TOKEN: optionalString,
    /**
     * Exact-time scheduler (QStash-style delayed HTTP trigger). When QSTASH_TOKEN
     * is set, SLA/job wake-ups are published to QStash which calls back
     * POST {PUBLIC_API_URL}/v1/internal/jobs/trigger. Unset: in-process timer
     * fallback (development only) + the hourly cron.
     */
    QSTASH_URL: z.string().default('https://qstash.upstash.io'),
    QSTASH_TOKEN: optionalString,
    /** Verifies QStash callbacks (Upstash-Signature JWT, HS256). */
    QSTASH_CURRENT_SIGNING_KEY: optionalString,
    QSTASH_NEXT_SIGNING_KEY: optionalString,
    /** Disable the dev in-process timer (tests set this). */
    DISABLE_INPROCESS_SCHEDULER: bool,
    /** Python worker base URL (mesh preview, DICOM de-identification). Unset: in-process fallback. */
    WORKER_URL: optionalString,
    /** Sent as x-worker-secret to the worker. */
    WORKER_SHARED_SECRET: optionalString,
    // ── Phase 4: integrations-ai ──
    /** AI first-draft provider: none | local (prep package via the worker) | dentbird | threeshape_automate (stubs). */
    AI_DRAFT_PROVIDER: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
      z.enum(['none', 'local', 'dentbird', 'threeshape_automate']).default('local'),
    ),
    /** Claude (Anthropic) for case-chat moderation + helpers. Unset: AI parts are skipped (no-op). */
    ANTHROPIC_API_KEY: optionalString,
    /** Dentbird Open API (OAuth2 + PKCE). Needs a contract with Imagoworks. */
    DENTBIRD_CLIENT_ID: optionalString,
    DENTBIRD_CLIENT_SECRET: optionalString,
    DENTBIRD_API_URL: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
      z.string().default('https://open-api.dentbird.com'),
    ),
    /** HMAC secret for MOCK / generic webhook + email-in signatures (>= 16 chars). Dev fallback derived. */
    SCANNER_WEBHOOK_SECRET: optionalString,
    /** Domain of the inbound email address shown for email-in (e.g. in.dentacarve.com). */
    SCANNER_EMAIL_IN_DOMAIN: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
      z.string().default('in.dentacarve.local'),
    ),
    /** Partner OAuth clients (blank until the vendor partner agreement is signed). */
    THREESHAPE_CLIENT_ID: optionalString,
    THREESHAPE_CLIENT_SECRET: optionalString,
    THREESHAPE_AUTH_URL: optionalString,
    THREESHAPE_TOKEN_URL: optionalString,
    THREESHAPE_API_URL: optionalString,
    MEDIT_CLIENT_ID: optionalString,
    MEDIT_CLIENT_SECRET: optionalString,
    MEDIT_AUTH_URL: optionalString,
    MEDIT_TOKEN_URL: optionalString,
    MEDIT_API_URL: optionalString,
    ITERO_CLIENT_ID: optionalString,
    ITERO_CLIENT_SECRET: optionalString,
    ITERO_TOKEN_URL: optionalString,
    ITERO_API_URL: optionalString,
    DEXIS_CLIENT_ID: optionalString,
    DEXIS_CLIENT_SECRET: optionalString,
    DEXIS_API_URL: optionalString,
    /** PEM private key for expo-updates code signing (inline, \n escaped) … */
    EXPO_OTA_PRIVATE_KEY: optionalString,
    /** … or a path to the PEM file (dev key: pnpm --filter @dd/api ota:keygen). */
    EXPO_OTA_PRIVATE_KEY_PATH: optionalString,
    /** Key id in the expo-signature header (must match the app's codeSigningMetadata.keyid). */
    EXPO_OTA_KEY_ID: z.string().default('main'),
    GATEWAY_SECRET: optionalString,
    /** Scales every in-app rate limit (tests raise it; 1 in production). */
    RATE_LIMIT_MULTIPLIER: z.coerce.number().positive().max(1000).default(1),
    /** Set by Vercel; switches monitoring to flush-before-response. */
    VERCEL: optionalString,
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production') {
      if (env.ENABLE_DEV_OTP)
        ctx.addIssue({
          code: 'custom',
          path: ['ENABLE_DEV_OTP'],
          message: 'Dev OTP can never be enabled in production',
        });
      if (env.STORAGE_DRIVER === 'local')
        ctx.addIssue({
          code: 'custom',
          path: ['STORAGE_DRIVER'],
          message: 'Local file storage is for development only; use r2 or s3 in production',
        });
      if (env.STORAGE_DRIVER === 's3' && (!env.S3_BUCKET || !env.AWS_REGION))
        ctx.addIssue({
          code: 'custom',
          path: ['S3_BUCKET'],
          message: 'STORAGE_DRIVER=s3 needs S3_BUCKET and AWS_REGION',
        });
      if (env.JOB_QUEUE_DRIVER === 'sqs' && (!env.SQS_QUEUE_URL || !env.AWS_REGION))
        ctx.addIssue({
          code: 'custom',
          path: ['SQS_QUEUE_URL'],
          message: 'JOB_QUEUE_DRIVER=sqs needs SQS_QUEUE_URL and AWS_REGION',
        });
      if (env.EMAIL_PROVIDER === 'ses' && !env.AWS_REGION)
        ctx.addIssue({
          code: 'custom',
          path: ['AWS_REGION'],
          message: 'EMAIL_PROVIDER=ses needs AWS_REGION',
        });
      if (env.PAYMENT_PROVIDER === 'test')
        ctx.addIssue({
          code: 'custom',
          path: ['PAYMENT_PROVIDER'],
          message: 'The test payment provider can never be used in production',
        });
      if (env.WORKER_URL && (!env.WORKER_SHARED_SECRET || env.WORKER_SHARED_SECRET.length < 32))
        ctx.addIssue({
          code: 'custom',
          path: ['WORKER_SHARED_SECRET'],
          message: 'WORKER_SHARED_SECRET (>= 32 chars) is required with WORKER_URL in production',
        });
      if (env.CORS_ORIGINS.some((o) => o === '*' || !o.startsWith('https://')))
        ctx.addIssue({
          code: 'custom',
          path: ['CORS_ORIGINS'],
          message: 'CORS_ORIGINS must be an explicit list of https:// origins in production',
        });
      if (!env.DATA_ENCRYPTION_KEYS)
        ctx.addIssue({
          code: 'custom',
          path: ['DATA_ENCRYPTION_KEYS'],
          message: 'DATA_ENCRYPTION_KEYS is required in production (PHI column encryption)',
        });
      if (!env.BLIND_INDEX_KEY || env.BLIND_INDEX_KEY.length < 32)
        ctx.addIssue({
          code: 'custom',
          path: ['BLIND_INDEX_KEY'],
          message: 'BLIND_INDEX_KEY (>= 32 chars) is required in production',
        });
      if (env.RELEASE_TOKEN && env.RELEASE_TOKEN.length < 32)
        ctx.addIssue({
          code: 'custom',
          path: ['RELEASE_TOKEN'],
          message: 'RELEASE_TOKEN must be at least 32 chars in production',
        });
      for (const k of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'CRON_SECRET'] as const) {
        if (!env[k] || env[k]!.length < 32)
          ctx.addIssue({
            code: 'custom',
            path: [k],
            message: `${k} must be set (>= 32 chars) in production`,
          });
      }
    }
  })
  .transform((env) => ({
    ...env,
    /** Dev OTP only when BOTH NODE_ENV=development AND ENABLE_DEV_OTP=true (the earlier app rule). */
    devOtpEnabled: env.NODE_ENV === 'development' && env.ENABLE_DEV_OTP,
    /** Automated tests capture OTPs in memory instead of sending (NODE_ENV=test only). */
    testOtpOutbox: env.NODE_ENV === 'test',
    isProduction: env.NODE_ENV === 'production',
    isServerless: Boolean(env.VERCEL),
    // Dev-only fallbacks so a fresh checkout boots. Never used in production (refined above).
    JWT_ACCESS_SECRET: env.JWT_ACCESS_SECRET ?? 'dev-only-access-secret-change-me-0000000000',
    JWT_REFRESH_SECRET: env.JWT_REFRESH_SECRET ?? 'dev-only-refresh-secret-change-me-000000000',
    /** kid -> secret for verifying access tokens (current first). */
    jwtAccessKeys: parseKeyring(
      env.JWT_ACCESS_KID,
      env.JWT_ACCESS_SECRET ?? 'dev-only-access-secret-change-me-0000000000',
      env.JWT_ACCESS_PREVIOUS_KEYS,
    ),
    DATA_ENCRYPTION_KEYS:
      env.DATA_ENCRYPTION_KEYS ??
      // Fixed LOCAL key so dev/test data stays readable across restarts. Never used in production.
      'dev1:ZGV2LW9ubHktcGhpLWtleS1ub3QtZm9yLXByb2R1Y3Q=',
    BLIND_INDEX_KEY: env.BLIND_INDEX_KEY ?? 'dev-only-blind-index-key-change-me-00000000',
    FILE_URL_SECRET:
      env.FILE_URL_SECRET ??
      `${env.JWT_ACCESS_SECRET ?? 'dev-only-access-secret-change-me-0000000000'}:files`,
  }));

export type AppEnv = z.infer<typeof EnvSchema>;

/** Current kid/secret plus "kid:secret,…" retired keys → ordered map (current first). */
export function parseKeyring(
  currentKid: string,
  currentSecret: string,
  previous?: string,
): Map<string, string> {
  const ring = new Map<string, string>([[currentKid, currentSecret]]);
  for (const part of (previous ?? '').split(',')) {
    const i = part.indexOf(':');
    if (i <= 0) continue;
    const kid = part.slice(0, i).trim();
    const secret = part.slice(i + 1).trim();
    if (kid && secret && !ring.has(kid)) ring.set(kid, secret);
  }
  return ring;
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  return parsed.data;
}
