import { expect, test } from '@playwright/test';

test('production cache includes bundled word audio for offline fetch @audio', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    if (!registration.active) await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  const recording = await page.evaluate(async () => {
    const response = await fetch('/assets/audio/words/class.wav');
    const bytes = await response.arrayBuffer();
    return { ok: response.ok, size: bytes.byteLength };
  });
  expect(recording.ok).toBe(true);
  expect(recording.size).toBeGreaterThan(1000);
});
