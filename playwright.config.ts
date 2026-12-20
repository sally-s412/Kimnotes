import { defineConfig, devices } from '@playwright/test';
import { existsSync } from 'node:fs';

// In this sandbox a Chromium build is pre-installed; elsewhere Playwright's own is used.
const executablePath = process.env.PW_CHROMIUM ?? (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  expect: { timeout: 8_000 },
  fullyParallel: true,
  workers: 4,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173',
    locale: 'vi-VN',
    trace: 'off',
    serviceWorkers: 'block',
    launchOptions: { executablePath },
  },
  webServer: [
    {
      command: 'npx vite preview --port 4173 --strictPort',
      url: 'http://localhost:4173',
      reuseExistingServer: true,
    },
    {
      // the app plus /api/sync on a throwaway embedded Postgres, for e2e/sync.spec.ts
      command: 'npx tsx server/local.ts --port 4174 --memory',
      url: 'http://localhost:4174/api/sync?op=status',
      reuseExistingServer: true,
    },
  ],
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } }, testIgnore: /mobile\.spec/ },
    { name: 'phone', use: { ...devices['iPhone 13'], browserName: 'chromium', defaultBrowserType: 'chromium' }, testMatch: /mobile\.spec/ },
  ],
});
