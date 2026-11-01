import { openParentSection } from './parent.helpers';
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';

async function readInventory(page: Page, profileId = 'local-player') {
  return page.evaluate(async profileId => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    const saved = await new Promise<any>(resolve => { const request = db.transaction('inventory').objectStore('inventory').get(profileId); request.onsuccess = () => resolve(request.result); }); db.close(); return saved;
  }, profileId);
}

async function openParent(page: Page) {
  const button = page.getByRole('button', { name: /Parent area/ });
  await button.focus(); await page.keyboard.down('Space');
  await expect(page.getByRole('heading', { name: 'Words for the next adventure.' })).toBeVisible();
  await page.keyboard.up('Space');
  await openParentSection(page, 'profiles');
}

test('badge choices survive reload and each child keeps their own image', async ({ page }, testInfo) => {
  test.setTimeout(60000);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('/'); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await openParent(page);
  await page.getByRole('button', { name: 'Rocket badge', exact: true }).click();
  await page.getByRole('button', { name: 'Violet badge color', exact: true }).click();
  await page.getByLabel('Badge letter').selectOption('F');
  await page.getByRole('button', { name: 'Save parent settings', exact: true }).click();
  await expect(page.getByLabel('Badge letter')).toHaveValue('F');
  await page.getByRole('button', { name: 'Save profile image', exact: true }).click();
  await expect(page.getByText('Profile image saved on this device.', { exact: true })).toBeVisible();
  await page.locator('.profile-image-picker').screenshot({ path: testInfo.outputPath('badge-picker.png') });
  await page.getByRole('button', { name: 'Back to hangar', exact: true }).click();
  await expect(page.locator('.hangar-caption svg text')).toHaveText('F');
  await page.reload(); await expect(page.locator('.hangar-caption svg text')).toHaveText('F');
  await openParent(page);
  await expect(page.getByRole('button', { name: 'Rocket badge', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('Badge letter')).toHaveValue('F');
  await openParentSection(page, 'profiles');
  await page.getByLabel('Add a child profile').fill('Second pilot'); await page.getByRole('button', { name: 'Create profile', exact: true }).click();
  await expect(page.getByLabel('Selected child')).not.toHaveValue('local-player');
  await page.getByRole('button', { name: 'Diamond badge', exact: true }).click();
  await page.getByRole('button', { name: 'Coral badge color', exact: true }).click();
  await page.getByLabel('Badge letter').selectOption('S');
  await page.getByRole('button', { name: 'Save profile image', exact: true }).click();
  await expect(page.getByText('Profile image saved on this device.', { exact: true })).toBeVisible();
  await page.getByLabel('Selected child').selectOption('local-player');
  await expect(page.getByLabel('Badge letter')).toHaveValue('F');
  await page.getByLabel('Selected child').selectOption({ label: 'Second pilot' });
  await expect(page.getByLabel('Badge letter')).toHaveValue('S');
  expect(errors).toEqual([]);
});

test('PNG uploads validate, survive settings saves and restore from the full profile backup', async ({ page }, testInfo) => {
  test.setTimeout(60000);
  await page.goto('/'); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible(); await openParent(page);
  await page.getByLabel('Upload custom profile PNG').setInputFiles('tests/fixtures/profile-64.png');
  await expect(page.locator('.avatar-error')).toContainText('128 × 128');
  await page.getByLabel('Upload custom profile PNG').setInputFiles('tests/fixtures/profile-128.png');
  await expect(page.getByText('Upload preview ready. Save to use this image.')).toBeVisible();
  const preview = page.getByRole('img', { name: 'Profile image preview', exact: true });
  await expect(preview).toHaveAttribute('src', /^data:image\/png;base64,/);
  const dataUrl = await preview.getAttribute('src');
  await page.getByRole('button', { name: 'Save profile image', exact: true }).click();
  await expect(page.getByText('Profile image saved on this device.')).toBeVisible();
  await page.getByRole('button', { name: 'Save parent settings', exact: true }).click();
  await expect(page.getByText('Parent settings saved.', { exact: true })).toBeVisible();
  await openParentSection(page, 'profiles');
  await expect(preview).toHaveAttribute('src', dataUrl!);
  await openParentSection(page, 'backups');
  const downloading = page.waitForEvent('download'); await page.getByRole('button', { name: 'Export full backup ZIP', exact: true }).click();
  const download = await downloading, buffer = readFileSync((await download.path())!);
  const archive = unzipSync(new Uint8Array(buffer)), save = JSON.parse(strFromU8(archive['save.json']));
  expect(save.profile.avatar).toEqual({ kind: 'upload', dataUrl });
  await openParentSection(page, 'profiles');
  await page.getByRole('button', { name: 'Use default badge', exact: true }).click();
  await page.getByRole('button', { name: 'Save profile image', exact: true }).click();
  await expect(page.getByText('Profile image saved on this device.')).toBeVisible();
  await openParentSection(page, 'backups');
  await page.getByLabel('Preview full ZIP backup (under 100 MB)').setInputFiles({ name: 'avatar-backup.zip', mimeType: 'application/zip', buffer });
  await expect(page.getByRole('img', { name: 'Backed-up pilot profile image', exact: true })).toHaveAttribute('src', dataUrl!);
  await page.getByRole('checkbox', { name: 'Replace the selected profile with this backup.' }).check();
  await page.getByRole('button', { name: 'Replace save with previewed backup', exact: true }).click();
  await expect(page.getByText('Full backup restored. Your saved history, ship, and recordings are ready.')).toBeVisible();
  await openParentSection(page, 'profiles');
  await expect(preview).toHaveAttribute('src', dataUrl!);
  await openParentSection(page, 'profiles');
  await page.locator('.profile-image-picker').screenshot({ path: testInfo.outputPath('uploaded-profile.png') });
  await page.getByRole('button', { name: 'Back to hangar', exact: true }).click(); await page.reload();
  await expect(page.locator('.hangar-caption img')).toHaveAttribute('src', dataUrl!);
});

test('parent counts, names and category resets remain scoped and history resets still export a valid backup', async ({ page }) => {
  test.setTimeout(60000); await page.goto('/'); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible(); await openParent(page);
  await page.getByLabel('Pilot name', { exact: true }).fill('First pilot'); await page.getByRole('button', { name: 'Save pilot name', exact: true }).click();
  await expect(page.getByText('Pilot name saved.', { exact: true })).toBeVisible();
  await page.getByLabel('Set Adventure Stars').fill('90'); await page.getByLabel('Set Salvage', { exact: true }).fill('30');
  await page.getByRole('button', { name: 'Save collection counts', exact: true }).click(); await expect(page.getByText('Collection counts saved.', { exact: true })).toBeVisible();
  await page.getByLabel('Set Adventure Stars').fill('0'); await page.getByLabel('Set Salvage', { exact: true }).fill('-1');
  await page.getByRole('button', { name: 'Save collection counts', exact: true }).click(); await expect(page.getByText(/Collection counts must be whole/)).toBeVisible();
  expect(await readInventory(page)).toMatchObject({ lifetimeStars: 90, salvage: 30 });
  await openParentSection(page, 'profiles');
  await page.getByLabel('Add a child profile').fill('Second pilot'); await page.getByRole('button', { name: 'Create profile', exact: true }).click();
  await expect(page.getByLabel('Selected child')).not.toHaveValue('local-player');
  await page.getByLabel('Set Adventure Stars').fill('40'); await page.getByLabel('Set Salvage', { exact: true }).fill('8');
  await page.getByRole('button', { name: 'Save collection counts', exact: true }).click(); await expect(page.getByText('Collection counts saved.', { exact: true })).toBeVisible();
  page.once('dialog', dialog => dialog.accept()); await page.getByRole('button', { name: 'Reset Adventure Stars', exact: true }).click();
  await expect(page.getByLabel('Set Adventure Stars')).toHaveValue('0'); await expect(page.getByLabel('Set Salvage', { exact: true })).toHaveValue('8');
  await page.getByLabel('Selected child').selectOption('local-player'); await expect(page.getByLabel('Set Adventure Stars')).toHaveValue('90');
  await expect(page.getByLabel('Set Salvage', { exact: true })).toHaveValue('30');
  page.once('dialog', dialog => dialog.accept()); await page.getByRole('button', { name: 'Reset learning history', exact: true }).click();
  await expect(page.getByText('Practice history and session reports reset.', { exact: true })).toBeVisible();
  await openParentSection(page, 'backups');
  const downloading = page.waitForEvent('download'); await page.getByRole('button', { name: 'Export full backup ZIP', exact: true }).click();
  const downloaded = await downloading, save = JSON.parse(strFromU8(unzipSync(new Uint8Array(readFileSync((await downloaded.path())!)))['save.json']));
  expect(save.grants).toEqual([]); expect(save.inventory).toMatchObject({ lifetimeStars: 90, salvage: 30 });
  expect(save.profile.nickname).toBe('First pilot');
});

test('a mission lock in another tab blocks resets and count edits', async ({ page }) => {
  await page.goto('/'); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible(); await openParent(page);
  const other = await page.context().newPage(); await other.goto('/');
  await other.evaluate(() => new Promise<void>(acquired => {
    void navigator.locks.request('wordship-play', async () => {
      acquired(); await new Promise<void>(release => { (window as any).releaseReviewLock = release; });
    });
  }));
  await page.getByLabel('Set Adventure Stars').fill('90'); await page.getByRole('button', { name: 'Save collection counts', exact: true }).click();
  await expect(page.getByText(/A mission is running in another tab/)).toBeVisible(); expect((await readInventory(page)).lifetimeStars).toBe(0);
  page.once('dialog', dialog => dialog.accept()); await page.getByRole('button', { name: 'Reset learning history', exact: true }).click();
  await expect(page.getByText(/A mission is running in another tab/)).toBeVisible();
  await other.evaluate(() => (window as any).releaseReviewLock()); await other.close();
});

test('restoring into a second child keeps subsequent settings edits on that child', async ({ page }) => {
  test.setTimeout(60000); await page.goto('/'); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible(); await openParent(page);
  await page.getByLabel('Pilot name', { exact: true }).fill('Source child'); await page.getByRole('button', { name: 'Save pilot name', exact: true }).click();
  await expect(page.getByText('Pilot name saved.', { exact: true })).toBeVisible();
  await openParentSection(page, 'backups');
  const downloading = page.waitForEvent('download'); await page.getByRole('button', { name: 'Export full backup ZIP', exact: true }).click();
  const file = readFileSync((await (await downloading).path())!);
  await openParentSection(page, 'profiles');
  await page.getByLabel('Add a child profile').fill('Target child'); await page.getByRole('button', { name: 'Create profile', exact: true }).click();
  await expect(page.getByLabel('Selected child')).not.toHaveValue('local-player'); const targetId = await page.getByLabel('Selected child').inputValue();
  await openParentSection(page, 'backups');
  await page.getByLabel('Preview full ZIP backup (under 100 MB)').setInputFiles({ name: 'source.zip', mimeType: 'application/zip', buffer: file });
  await page.getByRole('checkbox', { name: 'Replace the selected profile with this backup.' }).check();
  await page.getByRole('button', { name: 'Replace save with previewed backup', exact: true }).click();
  await expect(page.getByText('Full backup restored. Your saved history, ship, and recordings are ready.')).toBeVisible();
  await expect(page.getByLabel('Selected child')).toHaveValue(targetId);
  await openParentSection(page, 'controls');
  await page.getByLabel('Precision controls: tap/click a pod to command capture.').check(); await page.getByRole('button', { name: 'Save parent settings', exact: true }).click();
  await expect(page.getByText('Parent settings saved.', { exact: true })).toBeVisible();
  const profiles = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    const saved = await new Promise<any[]>(resolve => { const request = db.transaction('profiles').objectStore('profiles').getAll(); request.onsuccess = () => resolve(request.result); }); db.close(); return saved;
  });
  expect(profiles.find(profile => profile.id === targetId)?.precision).toBe(true); expect(profiles.find(profile => profile.id === 'local-player')?.precision ?? false).toBe(false);
});
