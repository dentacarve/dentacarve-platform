import { defineConfig } from 'vitest/config';

// Resolve workspace packages (@dd/*) to their TypeScript source in tests.
const conditions = ['@dd/source', 'import', 'module', 'node', 'default'];

export default defineConfig({
  resolve: { conditions },
  ssr: { resolve: { conditions, externalConditions: ['@dd/source'] } },
  test: { include: ['test/**/*.test.ts'] },
});
