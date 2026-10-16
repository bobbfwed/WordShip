import { defineConfig, devices, webkit } from '@playwright/test';
import { existsSync } from 'node:fs';

const projects = [
  { name: 'small-android-chromium', use: { ...devices['Pixel 7'] } },
  { name: 'small-iphone-shaped-chromium', use: { ...devices['iPhone 13'], browserName: 'chromium' as const } },
  { name: 'tablet-chromium', use: { ...devices['iPad Mini'], browserName: 'chromium' as const } },
];

if (existsSync(webkit.executablePath())) {
  projects.push({ name: 'iphone-webkit', use: { ...devices['iPhone 13'], browserName: 'webkit' as const } } as (typeof projects)[number]);
}

export default defineConfig({
  testDir: './tests/mobile',
  outputDir: './test-results-mobile',
  fullyParallel: false,
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:4176', trace: 'retain-on-failure', serviceWorkers: 'allow' },
  projects,
  webServer: {
    command: 'npm run mobile:preview',
    url: 'http://127.0.0.1:4176',
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
