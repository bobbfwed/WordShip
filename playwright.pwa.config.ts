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
    // Production caching tests use isolated browser saves, never the developer's live Firebase project.
    env: {
      VITE_FIREBASE_API_KEY: '', VITE_FIREBASE_AUTH_DOMAIN: '', VITE_FIREBASE_PROJECT_ID: '',
      VITE_FIREBASE_APP_ID: '', VITE_FIREBASE_MESSAGING_SENDER_ID: '', VITE_GOOGLE_WEB_CLIENT_ID: '',
    },
    url: 'http://127.0.0.1:4175',
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
