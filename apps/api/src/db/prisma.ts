/**
 * Lazy Prisma client (adapted from the earlier app lib/db.ts).
 *
 * The Proxy defers `new PrismaClient()` to the first property access, so
 * importing this module (from seeds, scripts, tests or code shared with
 * non-DB contexts) never throws when DATABASE_URL is missing and never opens
 * a connection until a query actually runs — which also keeps Neon compute
 * asleep until needed.
 *
 * Neon note: when we move to Neon, swap in `@prisma/adapter-neon` here (the earlier app
 * pattern: serverless driver + IPv4 WebSocket patch + longer interactive
 * transaction timeouts: maxWait 15s / timeout 20s for cold starts). Local
 * Postgres uses the default engine.
 */
import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as { __ddPrisma?: PrismaClient };
let cached: PrismaClient | null = null;

export function getPrismaClient(): PrismaClient {
  if (cached) return cached;
  if (globalForPrisma.__ddPrisma) {
    cached = globalForPrisma.__ddPrisma;
    return cached;
  }
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
  cached = new PrismaClient({
    // Cold starts on serverless Postgres can exceed Prisma's 2s/5s defaults (the earlier app lesson).
    transactionOptions: { maxWait: 15_000, timeout: 20_000 },
    log: process.env.LOG_LEVEL === 'debug' ? ['warn', 'error'] : ['error'],
  });
  if (process.env.NODE_ENV !== 'production') globalForPrisma.__ddPrisma = cached;
  return cached;
}

export const db: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getPrismaClient();
    const value = Reflect.get(client, prop, client) as unknown;
    return typeof value === 'function'
      ? (value as (...a: unknown[]) => unknown).bind(client)
      : value;
  },
});

export async function disconnectPrisma(): Promise<void> {
  if (cached) {
    await cached.$disconnect();
    cached = null;
    delete globalForPrisma.__ddPrisma;
  }
}
