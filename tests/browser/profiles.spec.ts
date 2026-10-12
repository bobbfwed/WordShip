import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';

async function openParent(page: Page) {
  const button = page.getByRole('button', { name: /Parent area/ });
  await button.focus(); await page.keyboard.down('Space');
  await expect(page.getByRole('heading', { name: 'Child profiles and progress' })).toBeVisible();
  await page.keyboard.up('Space');
}

test('badge choices survive reload and each child keeps their own image', async ({ page }, testInfo) => {
  test.setTimeout(60000);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('/'); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await openParent(page);
  await page.getByRole('button', { name: 'Rocket badge', exact: true }).click();
  await page.getByRole('button', { name: 'Violet badge color', exact: true }).click();
  await page.getByLabel('Badge letter').selectOption('F');
  await page.getByRole('button', { name: 'Save profile image', exact: true }).click();
  await expect(page.getByText('Profile image saved on this device.', { exact: true })).toBeVisible();
  await page.locator('.profile-image-picker').screenshot({ path: testInfo.outputPath('badge-picker.png') });
  await page.getByRole('button', { name: 'Back to hangar', exact: true }).click();
  await expect(page.locator('.pilot-identity svg text')).toHaveText('F');
  await page.reload(); await expect(page.locator('.pilot-identity svg text')).toHaveText('F');
  await openParent(page);
  await expect(page.getByRole('button', { name: 'Rocket badge', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('Badge letter')).toHaveValue('F');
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
  await expect(preview).toHaveAttribute('src', dataUrl!);
  const downloading = page.waitForEvent('download'); await page.getByRole('button', { name: 'Export full backup ZIP', exact: true }).click();
  const download = await downloading, buffer = readFileSync((await download.path())!);
  const archive = unzipSync(new Uint8Array(buffer)), save = JSON.parse(strFromU8(archive['save.json']));
  expect(save.profile.avatar).toEqual({ kind: 'upload', dataUrl });
  await page.getByRole('button', { name: 'Use default badge', exact: true }).click();
  await page.getByRole('button', { name: 'Save profile image', exact: true }).click();
  await expect(page.getByText('Profile image saved on this device.')).toBeVisible();
  await page.getByLabel('Preview full ZIP backup (under 100 MB)').setInputFiles({ name: 'avatar-backup.zip', mimeType: 'application/zip', buffer });
  await expect(page.getByRole('img', { name: 'Backed-up pilot profile image', exact: true })).toHaveAttribute('src', dataUrl!);
  await page.getByRole('checkbox', { name: 'Replace the selected profile with this backup.' }).check();
  await page.getByRole('button', { name: 'Replace save with previewed backup', exact: true }).click();
  await expect(page.getByText('Full backup restored. Your saved history, ship, and recordings are ready.')).toBeVisible();
  await expect(preview).toHaveAttribute('src', dataUrl!);
  await page.locator('.profile-image-picker').screenshot({ path: testInfo.outputPath('uploaded-profile.png') });
  await page.getByRole('button', { name: 'Back to hangar', exact: true }).click(); await page.reload();
  await expect(page.locator('.pilot-identity img')).toHaveAttribute('src', dataUrl!);
});
