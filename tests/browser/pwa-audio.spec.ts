import { expect, test } from '@playwright/test';

test('production cache includes bundled word and expanded combat audio for offline fetch @audio', async ({ page, context }) => {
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
  const expansion = await page.evaluate(async () => Promise.all([
    '/assets/expansion/audio/weapons/comet-lance.wav', '/assets/expansion/audio/pulses/chrono-echo.wav',
    '/assets/expansion/maps/solar-crown/near.png', '/assets/expansion/ships/canopies/halo-eye.png',
  ].map(async path => {
    const response = await fetch(path), bytes = new Uint8Array(await response.arrayBuffer());
    return { path, ok: response.ok, size: bytes.byteLength, header: [...bytes.slice(0, 4)] };
  })));
  for (const asset of expansion) {
    expect(asset.ok, asset.path).toBe(true); expect(asset.size, asset.path).toBeGreaterThan(100);
    expect(asset.header, asset.path).toEqual(asset.path.endsWith('.wav') ? [82, 73, 70, 70] : [137, 80, 78, 71]);
  }
});
