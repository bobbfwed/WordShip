import { expect, test, type Page } from '@playwright/test';

async function menuTime(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('wordship');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const logs = await new Promise<Array<{ menuDurationMs: number }>>((resolve, reject) => {
      const request = db.transaction('playLogs').objectStore('playLogs').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return logs.reduce((total, log) => total + log.menuDurationMs, 0);
  });
}

test('Parent editing pauses session timing and returning to hangar resumes local saves', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(speechSynthesis, 'getVoices', { value: () => [] });
  });
  await page.goto('/');
  await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await page.clock.install();
  const entry = page.getByRole('button', { name: /Parent area/ });
  await entry.focus();
  await page.keyboard.down('Space');
  await page.clock.runFor(3_200);
  await expect(page.getByRole('heading', { name: 'Words for the next adventure.', exact: true })).toBeVisible();
  await page.keyboard.up('Space');
  // Allow the child-time write captured at the screen boundary to commit.
  await expect.poll(() => menuTime(page)).toBeGreaterThan(0);
  const before = await menuTime(page);
  await page.clock.runFor(65_000);
  expect(await menuTime(page)).toBe(before);

  await page.getByRole('button', { name: 'Save parent settings', exact: true }).click();
  await page.clock.runFor(5_000);
  expect(await menuTime(page)).toBe(before);
  await page.getByRole('button', { name: 'Back to hangar', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Play mission' })).toBeVisible();
  await page.clock.runFor(2_000);
  await expect.poll(() => menuTime(page)).toBeGreaterThanOrEqual(before + 1_000);
  expect(await menuTime(page)).toBeLessThan(before + 5_000);
});
