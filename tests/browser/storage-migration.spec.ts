import { openParentSection } from './parent.helpers';
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { readMigratedRows, seedLegacyDatabase } from './storage-migration.helpers';

const audioBytes = [3, 1, 4, 1, 5, 9, 2, 6, 5, 3, 5, 8, 9, 7, 9, 3];

async function launch(page: import('@playwright/test').Page, version: 3 | 5) {
  // Establish the origin without booting React and creating a current database first.
  await page.goto('/manifest.webmanifest');
  await seedLegacyDatabase(page, version);
  await page.goto('/');
  await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
}

test('schema-3 word save upgrades, reopens, and keeps its learning and recording data', async ({ page }) => {
  await launch(page, 3);
  const firstOpen = await readMigratedRows(page);
  expect(firstOpen.schemaVersion).toBe(6);
  expect(firstOpen.words).toContainEqual(expect.objectContaining({ id: 'legacy-class', profileId: 'local-player', normalizedText: 'class', introducedDate: '2026-01-15', priority: 'focus' }));
  expect(firstOpen.events).toContainEqual(expect.objectContaining({ eventId: 'legacy-evidence', contentId: 'legacy-class', outcome: 'independent_correct' }));
  expect(firstOpen.inventory).toContainEqual(expect.objectContaining({ profileId: 'local-player', lifetimeStars: 12, salvage: 7,
    loadout: expect.objectContaining({ hull: 'scout', wings: 'classic' }) }));
  expect(firstOpen.audio[0]).toMatchObject({ id: 'legacy-class-audio', transcript: 'class', bytes: audioBytes });

  await page.reload(); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  const reopened = await readMigratedRows(page);
  expect(reopened.words).toHaveLength(1);
  expect(reopened.events).toHaveLength(1); expect(reopened.inventory).toContainEqual(expect.objectContaining({ lifetimeStars: 12 }));
  expect(reopened.audio[0].bytes).toEqual(audioBytes);
});

test('schema-5 profiles stay isolated through reopen and full ZIP export', async ({ page }) => {
  await launch(page, 5);
  let saved = await readMigratedRows(page);
  expect(saved.schemaVersion).toBe(6);
  expect(saved.profiles.map(profile => profile.id).sort()).toEqual(['isolated-pilot', 'local-player']);
  expect(saved.words).toContainEqual(expect.objectContaining({ id: 'legacy-class', profileId: 'local-player' }));
  expect(saved.words).toContainEqual(expect.objectContaining({ id: 'isolated-class', profileId: 'isolated-pilot' }));
  expect(saved.events).toHaveLength(1); expect(saved.grants).toHaveLength(1); expect(saved.sessions).toHaveLength(1);
  expect(saved.inventory).toContainEqual(expect.objectContaining({ profileId: 'local-player', loadout: expect.objectContaining({ hull: 'scout', wings: 'classic' }) }));

  await page.reload(); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /Parent area/ }).focus(); await page.keyboard.down('Space');
  await expect(page.getByRole('heading', { name: 'Words for the next adventure.' })).toBeVisible(); await page.keyboard.up('Space');
  await openParentSection(page, 'backups');
  const downloadPromise = page.waitForEvent('download'); await page.getByRole('button', { name: 'Export full backup ZIP', exact: true }).click();
  const download = await downloadPromise, archive = unzipSync(new Uint8Array(readFileSync((await download.path())!)));
  const manifest = JSON.parse(strFromU8(archive['manifest.json']));
  const backup = JSON.parse(strFromU8(archive['save.json']));
  expect(manifest).toMatchObject({ format: 'wordship-backup', version: 4, databaseVersion: 5 });
  expect(backup.profile).toMatchObject({ id: 'local-player', nickname: 'Schema five pilot' });
  expect(backup.words).toContainEqual(expect.objectContaining({ id: 'legacy-class', introducedDate: '2026-01-15' }));
  expect(backup.events).toContainEqual(expect.objectContaining({ eventId: 'legacy-evidence' }));
  expect(backup.inventory).toMatchObject({ lifetimeStars: 12, salvage: 7, loadout: { hull: 'scout', wings: 'classic' } });
  expect(backup.audio).toHaveLength(1);
  expect([...archive['audio/0.bin']]).toEqual([3, 1, 4, 1, 5, 9, 2, 6, 5, 3, 5, 8, 9, 7, 9, 3]);
  saved = await readMigratedRows(page);
  expect(saved.inventory).toContainEqual(expect.objectContaining({ profileId: 'isolated-pilot', lifetimeStars: 2, salvage: 1 }));
  expect(saved.audio[0].bytes).toEqual(audioBytes);
});
