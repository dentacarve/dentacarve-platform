import { existsSync } from 'node:fs';
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// Load apps/api/.env for TEST_DATABASE_URL (integration tests skip without it).
if (existsSync('.env')) process.loadEnvFile('.env');

// Resolve workspace packages (@dd/*) to their TypeScript source in tests.
const conditions = ['@dd/source', 'node', 'import', 'default'];

export default defineConfig({
  // SWC emits decorator metadata, which NestJS DI and Swagger need (esbuild doesn't).
  plugins: [swc.vite({ module: { type: 'es6' } })],
  resolve: { conditions },
  ssr: { resolve: { conditions, externalConditions: ['@dd/source'] } },
  test: {
    include: ['test/**/*.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 120_000,
    globalSetup: ['test/e2e/global-setup.ts'],
    // e2e suites share one database; run files one after another.
    fileParallelism: false,
  },
});
