import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/browser',
  testMatch: 'pwa*.spec.ts',
  outputDir: './test-results-pwa',
  fullyParallel: false,
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:4175', trace: 'retain-on-failure', serviceWorkers: 'allow' },
  projects: [{ name: 'production-pwa-chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'node scripts/pwa-preview-server.mjs',
    url: 'http://127.0.0.1:4175',
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
