/**
 * Prepares dentaforge_test once per run: real migrations (never db push) +
 * the idempotent seed (no demo data), then test-friendly OTP limits.
 * Skipped when TEST_DATABASE_URL is not set.
 */
import { execSync } from 'node:child_process';
import { PrismaClient } from '@prisma/client';

export default async function setup(): Promise<void> {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) return;
  const env = { ...process.env, DATABASE_URL: url, SEED_DEMO: 'false', NODE_ENV: 'test' };
  execSync('npx prisma migrate deploy', { env, stdio: 'pipe' });
  execSync('npx prisma db seed', { env, stdio: 'pipe' });
  const prisma = new PrismaClient({ datasourceUrl: url });
  try {
    const value = {
      sendsPerWindow: 50,
      windowMinutes: 15,
      maxFailedAttempts: 5,
      lockMinutes: 30,
      codeLength: 6,
      expiryMinutes: 10,
      resendAfterSeconds: 0,
    };
    await prisma.setting.upsert({
      where: { key_scopeType_scopeId: { key: 'otp.limits', scopeType: 'GLOBAL', scopeId: '*' } },
      create: { key: 'otp.limits', scopeType: 'GLOBAL', scopeId: '*', value },
      update: { value },
    });
    // Suites were written for claim-based assignment; the auto-assign suite opts in itself.
    const assignment = { strategy: 'MANUAL', allowSelfClaim: true, respectShifts: false };
    await prisma.setting.upsert({
      where: {
        key_scopeType_scopeId: { key: 'designers.assignment', scopeType: 'GLOBAL', scopeId: '*' },
      },
      create: { key: 'designers.assignment', scopeType: 'GLOBAL', scopeId: '*', value: assignment },
      update: { value: assignment },
    });
    await prisma.rateLimit.deleteMany({});
  } finally {
    await prisma.$disconnect();
  }
}
