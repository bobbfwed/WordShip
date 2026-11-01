import { openParentSection } from './parent.helpers';
import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(speechSynthesis, 'getVoices', { value: () => [] }); });
});

async function parent(page: Page) {
  const button = page.getByRole('button', { name: /Parent area/ });
  await button.focus(); await page.keyboard.down('Space');
  await expect(page.getByRole('heading', { name: 'Words for the next adventure.', exact: true })).toBeVisible();
  await page.keyboard.up('Space');
  await openParentSection(page, 'cloud');
}

async function deviceSettings(page: Page) {
  await page.locator('summary').filter({ hasText: /^Device and pilot settings$/ }).click();
  await expect(page.getByLabel('Pilot nickname (optional)')).toBeVisible();
}

async function saveNickname(page: Page, nickname: string) {
  await parent(page); await deviceSettings(page);
  await page.getByLabel('Pilot nickname (optional)').fill(nickname);
  await page.getByRole('button', { name: 'Save settings', exact: true }).click();
  await expect(page.getByText('Settings saved on this device', { exact: true })).toBeVisible();
}

async function expectHangarNickname(page: Page, nickname: string) {
  await expect(page.locator('.hangar-caption strong')).toHaveText(nickname || 'Pilot');
}

test('unconfigured cloud setup leaves guest play, parent settings and backup available', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Play mission' })).toBeEnabled();
  await expect(page.locator('.cloud-menu-status')).toHaveText('Saved on this device');
  await parent(page);
  await expect(page.getByText('Google sign-in needs Firebase project configuration.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Connect Google', exact: true })).toHaveCount(0);
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export selected pilot ZIP', exact: true }).click();
  expect((await downloaded).suggestedFilename()).toBe('wordship-full-backup.zip');
  await page.getByRole('button', { name: 'Back to hangar', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Play mission' })).toBeEnabled();
});

test('returning from an offline account namespace preserves the independent guest save', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await saveNickname(page, 'Guest pilot');
  await page.evaluate(() => localStorage.setItem('wordship-cloud-namespace', 'offline-account-a'));
  await page.reload();
  await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await parent(page); await deviceSettings(page);
  await expect(page.getByLabel('Pilot nickname (optional)')).toHaveValue('');
  await page.getByLabel('Pilot nickname (optional)').fill('Account pilot');
  await page.getByRole('button', { name: 'Save settings', exact: true }).click();
  await expect(page.getByText('Settings saved on this device', { exact: true })).toBeVisible();
  await openParentSection(page, 'cloud');
  await expect(page.getByText('This offline save belongs to a previously connected account.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Not now (play on this device)', exact: true }).click();
  await expectHangarNickname(page, 'Guest pilot');
  expect(await page.evaluate(() => localStorage.getItem('wordship-cloud-namespace'))).toBeNull();
  await page.reload(); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await expectHangarNickname(page, 'Guest pilot');
  await page.evaluate(() => localStorage.setItem('wordship-cloud-namespace', 'offline-account-a'));
  await page.reload(); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await expectHangarNickname(page, 'Account pilot');
});

test('a different authenticated account leaves the previous account save isolated', async ({ page }) => {
  await page.goto('/'); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await saveNickname(page, 'Guest pilot');
  await page.evaluate(() => localStorage.setItem('wordship-cloud-namespace', 'previous-owner'));
  await page.reload(); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await parent(page); await deviceSettings(page);
  await page.getByLabel('Pilot nickname (optional)').fill('Previous account pilot');
  await page.getByRole('button', { name: 'Save settings', exact: true }).click();
  await expect(page.getByText('Settings saved on this device', { exact: true })).toBeVisible();
  // Exercise namespace switching with an adapter fixture; this does not test Google OAuth.
  await page.route('**/src/auth/WebGoogleAuthProvider.ts*', route => route.fulfill({ contentType: 'application/javascript', body: `
    export class WebGoogleAuthProvider {
      getStatus() { return { status: 'signedIn', currentUser: { uid: 'different-owner', displayName: 'Other parent', email: 'parent@example.test', photoURL: null }, error: null }; }
      getCurrentUser() { return this.getStatus().currentUser; }
      subscribe(listener) { listener(this.getStatus()); return () => {}; }
      async renderGoogleButton() { return () => {}; }
      async redirect() {}
      async signOut() {}
      dispose() {}
    }
  ` }));
  await page.reload();
  await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await expectHangarNickname(page, 'Guest pilot');
  expect(await page.evaluate(() => localStorage.getItem('wordship-cloud-namespace'))).toBeNull();
  const preserved = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship-account-previous-owner'); request.onsuccess = () => resolve(request.result); });
    const profile = await new Promise<any>(resolve => { const request = db.transaction('profiles').objectStore('profiles').get('local-player'); request.onsuccess = () => resolve(request.result); });
    db.close(); return profile.nickname;
  });
  expect(preserved).toBe('Previous account pilot');
});
