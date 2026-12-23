/** Boots the real Nest app against dentaforge_test with local drivers (no external providers). */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { type INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { lastTestOtp } from '../../src/infra/otp/test-otp.channel';
import { createApp } from '../../src/main';

export const TEST_DB = process.env.TEST_DATABASE_URL;

export interface Harness {
  app: INestApplication;
  http: ReturnType<typeof request>;
  prisma: PrismaClient;
  close(): Promise<void>;
}

export async function startApp(overrides: Record<string, string> = {}): Promise<Harness> {
  Object.assign(process.env, {
    NODE_ENV: 'test',
    DATABASE_URL: TEST_DB,
    LOG_LEVEL: 'error',
    ENABLE_DEV_OTP: '',
    MSG91_AUTH_KEY: '',
    MSG91_OTP_TEMPLATE_ID: '',
    RESEND_API_KEY: '',
    R2_ACCOUNT_ID: '',
    R2_ACCESS_KEY_ID: '',
    R2_SECRET_ACCESS_KEY: '',
    R2_BUCKET: '',
    RAZORPAY_KEY_ID: '',
    RAZORPAY_KEY_SECRET: '',
    RAZORPAY_WEBHOOK_SECRET: '',
    FIREBASE_SERVICE_ACCOUNT_JSON: '',
    // Phase 4 (payments-messaging): providers off unless a suite opts in.
    STRIPE_SECRET_KEY: '',
    STRIPE_PUBLISHABLE_KEY: '',
    STRIPE_WEBHOOK_SECRET: '',
    WHATSAPP_ACCESS_TOKEN: '',
    WHATSAPP_PHONE_NUMBER_ID: '',
    WHATSAPP_APP_SECRET: '',
    WHATSAPP_VERIFY_TOKEN: '',
    GATEWAY_SECRET: '',
    PUBLIC_API_URL: '',
    STORAGE_DRIVER: 'local',
    PAYMENT_PROVIDER: 'test',
    LOCAL_STORAGE_DIR: mkdtempSync(path.join(tmpdir(), 'dd-e2e-')),
    WORKER_URL: '',
    WORKER_SHARED_SECRET: '',
    QSTASH_TOKEN: '',
    CRON_SECRET: 'e2e-cron-secret-0123456789abcdef',
    DISABLE_INPROCESS_SCHEDULER: 'true',
    RATE_LIMIT_MULTIPLIER: '50',
    ALERT_EMAILS: '',
    EXPO_OTA_PRIVATE_KEY: '',
    EXPO_OTA_PRIVATE_KEY_PATH: '',
    ...overrides,
  });
  const app = await createApp();
  await app.init();
  const prisma = new PrismaClient({ datasourceUrl: TEST_DB });
  return {
    app,
    http: request(app.getHttpServer()),
    prisma,
    async close() {
      await prisma.$disconnect();
      await app.close();
    },
  };
}

let seq = 0;
/** Unique Indian mobile per test run (+91 9xxxxxxxxx). */
export function uniquePhone(): string {
  seq += 1;
  const n = (Date.now() % 1_000_000) * 100 + (seq % 100);
  return `+919${String(n).padStart(9, '0').slice(-9)}`;
}

export function uniqueEmail(tag = 'user'): string {
  seq += 1;
  return `${tag}.${Date.now()}.${seq}@e2e.test`;
}

export function codeFor(to: string): string {
  const m = lastTestOtp(to);
  if (!m) throw new Error(`no OTP sent to ${to}`);
  return m.code;
}

export interface Session {
  accessToken: string;
  refreshToken: string;
  userId: string;
  auth: { Authorization: string };
}

export async function login(h: Harness, identifier: string): Promise<Session> {
  const send = await h.http
    .post('/v1/auth/otp/send')
    .send({ identifier, purpose: 'LOGIN' })
    .expect(200);
  const to = identifier.includes('@') ? identifier.toLowerCase() : identifier;
  const v = await h.http
    .post('/v1/auth/otp/verify')
    .send({
      challengeId: send.body.challengeId,
      code: codeFor(to),
      device: { platform: 'ios', appVersion: 'e2e' },
    })
    .expect(200);
  const me = await h.http
    .get('/v1/me')
    .set('Authorization', `Bearer ${v.body.accessToken}`)
    .expect(200);
  return {
    accessToken: v.body.accessToken,
    refreshToken: v.body.refreshToken,
    userId: me.body.id,
    auth: { Authorization: `Bearer ${v.body.accessToken}` },
  };
}
