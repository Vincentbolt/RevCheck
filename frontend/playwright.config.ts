import { defineConfig } from '@playwright/test';

/** End-to-end tests against a running stack (backend :8080, web :5173). Run: npm run test:e2e */
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  retries: 0,
  reporter: [['list']],
  use: { launchOptions: {executablePath: process.env.CHROMIUM_PATH}, baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173', trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { browserName: 'chromium', viewport: { width: 1440, height: 900 } } }],
});
