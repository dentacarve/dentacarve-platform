import { defineConfig } from '@playwright/test';

/**
 * Smoke run against a running web app (pnpm dev:web) and API (localhost:4000).
 * Uses the installed Google Chrome (channel: 'chrome'), so no browser download is needed.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 120_000,
  expect: { timeout: 20_000 },
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: process.env.WEB_URL ?? 'http://localhost:3000',
    channel: 'chrome',
    headless: true,
    viewport: { width: 1440, height: 1000 },
    colorScheme: 'light',
  },
});
