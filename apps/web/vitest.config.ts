import path from 'node:path';
import { defineConfig } from 'vitest/config';

// Unit tests for pure server-side modules (SEO builders, content registries).
// Workspace packages (@dd/*) resolve to their TypeScript source, as in Next.
const conditions = ['@dd/source', 'import', 'module', 'node', 'default'];

export default defineConfig({
  resolve: { conditions, alias: { '@': path.resolve(__dirname, 'src') } },
  ssr: { resolve: { conditions, externalConditions: ['@dd/source'] } },
  test: { include: ['test/**/*.test.ts'], environment: 'node' },
});
