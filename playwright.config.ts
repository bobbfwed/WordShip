import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/browser',
  testIgnore: '**/pwa*.spec.ts',
  fullyParallel: false,
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:4173', trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'touch-chromium', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 4173 --strictPort',
    // Routine tests use local saves and explicit auth fixtures, even when a
    // developer has configured a live Firebase project in .env.local.
    env: {
      VITE_FIREBASE_API_KEY: '', VITE_FIREBASE_AUTH_DOMAIN: '', VITE_FIREBASE_PROJECT_ID: '',
      VITE_FIREBASE_APP_ID: '', VITE_FIREBASE_MESSAGING_SENDER_ID: '', VITE_GOOGLE_WEB_CLIENT_ID: '',
    },
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
  },
});
