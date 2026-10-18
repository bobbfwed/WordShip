import { expect, test } from '@playwright/test';
import { readMigratedRows, seedLegacyDatabase } from './storage-migration.helpers';

for (const version of [3, 5] as const) test(`an aborted schema-${version} upgrade preserves the save and Retry loading recovers without refresh`, async ({ page }) => {
  await page.goto('/manifest.webmanifest');
  await seedLegacyDatabase(page, version);
  await page.addInitScript(() => {
    const originalOpen = indexedDB.open;
    indexedDB.open = function (name, version) {
      const request = originalOpen.call(this, name, version);
      if (name === 'wordship' && version === 6 && !sessionStorage.getItem('test-aborted-upgrade')) {
        sessionStorage.setItem('test-aborted-upgrade', 'yes');
        // Register after idb's upgrade listener; abort after schema creation,
        // before commit, without throwing inside the app's upgrade callback.
        queueMicrotask(() => request.addEventListener('upgradeneeded', () => request.transaction?.abort(), { once: true }));
      }
      return request;
    };
  });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Save unavailable' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Play mission' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Parent area/ })).toHaveCount(0);
  // Updating remains available when a saved database requires a newer app;
  // parent forms and gameplay must not expose an unsaved default pilot.
  await page.getByRole('button', { name: 'App settings' }).click();
  await expect(page.getByRole('region', { name: 'WordShip app settings' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Parent area/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Back to save recovery' }).click();
  const before = await readMigratedRows(page);
  expect(before.schemaVersion).toBe(version);
  expect(before.events).toHaveLength(1);
  expect(before.grants).toHaveLength(1);
  expect(before.inventory).toContainEqual(expect.objectContaining({ profileId: 'local-player', lifetimeStars: 12, salvage: 7 }));

  let navigations = 0;
  page.on('framenavigated', frame => { if (frame === page.mainFrame()) navigations++; });
  await page.getByRole('button', { name: 'Retry loading save' }).click();
  await expect(page.getByRole('button', { name: 'Play mission' })).toBeEnabled();
  await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  const after = await readMigratedRows(page);
  expect(after.schemaVersion).toBe(6);
  expect(after.profiles).toEqual(before.profiles);
  expect(after.words).toEqual(before.words.map(word => ({ ...word, profileId: word.profileId ?? 'local-player' })));
  expect(after.events).toEqual(before.events);
  expect(after.grants).toEqual(before.grants);
  expect(after.audio).toEqual(before.audio);
  expect(after.inventory).toContainEqual(expect.objectContaining({ profileId: 'local-player', lifetimeStars: 12, salvage: 7 }));
  expect(navigations).toBe(0);
  expect(errors).toEqual([]);
});
