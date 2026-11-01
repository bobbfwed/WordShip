import { openParentSection } from './parent.helpers';
import { expect, test, type Page } from '@playwright/test';

async function openCloudParent(page: Page) {
  // Exercise the actual repository/engine/UI without Google credentials or a live database.
  await page.addInitScript(() => {
    localStorage.setItem('wordship-cloud-namespace', 'timing-browser-owner');
    Object.defineProperty(speechSynthesis, 'getVoices', { value: () => [] });
  });
  await page.route('**/src/auth/WebGoogleAuthProvider.ts*', route => route.fulfill({
    contentType: 'application/javascript', body: `
      export class WebGoogleAuthProvider {
        getStatus() { return { status: 'signedIn', currentUser: { uid: 'timing-browser-owner', email: 'parent@example.test' }, error: null }; }
        getCurrentUser() { return this.getStatus().currentUser; }
        subscribe(listener) { listener(this.getStatus()); return () => {}; }
        async renderGoogleButton() { return () => {}; }
        async signOut() {}
        dispose() {}
      }
    `,
  }));
  await page.route('**/src/sync/FirebaseRemoteStore.ts*', route => route.fulfill({
    contentType: 'application/javascript', body: `
      window.timingCloudRecords ??= new Map();
      export class SyncReceiveDeferredError extends Error {}
      export class FirebaseRemoteStore {
        async upload(record) {
          if (window.timingCloudFail) throw Object.assign(
            new Error('Cloud write did not finish within 30 seconds. Your changes are saved locally and will retry.'),
            { code: 'firebase-request-timeout' });
          window.timingCloudRecords.set(record.kind + '/' + record.id, structuredClone(record));
        }
        async scan(ownerUid, signal, receive) { await receive([...window.timingCloudRecords.values()]); }
      }
    `,
  }));
  await page.goto('/');
  await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as any).timingCloudRecords?.size ?? 0)).toBeGreaterThan(0);
  await page.clock.install();
  const entry = page.getByRole('button', { name: /Parent area/ });
  await entry.focus();
  await page.keyboard.down('Space');
  await page.clock.runFor(3_200);
  await expect(page.getByRole('heading', { name: 'Words for the next adventure.', exact: true })).toBeVisible();
  await page.keyboard.up('Space');
  await openParentSection(page, 'cloud');
  await page.getByRole('button', { name: 'Sync now', exact: true }).click();
  await expect(page.locator('.cloud-settings [role="status"]')).toHaveText('Uploads saved · downloads apply when you return to hangar');
  await expect(page.locator('.cloud-settings')).toContainText('0 pending local entries');
}

test('Parent idle time creates no cloud records while settings still upload with honest status', async ({ page }) => {
  await openCloudParent(page);
  const status = page.locator('.cloud-settings [role="status"]');
  await openParentSection(page, 'cloud');
  await expect(status).toHaveText('Uploads saved · downloads apply when you return to hangar');
  await expect(page.locator('.cloud-settings')).toContainText('0 pending local entries');
  const count = await page.evaluate(() => (window as any).timingCloudRecords.size);
  await page.clock.runFor(65_000);
  await openParentSection(page, 'cloud');
  await expect(status).toHaveText('Uploads saved · downloads apply when you return to hangar');
  expect(await page.evaluate(() => (window as any).timingCloudRecords.size)).toBe(count);

  await openParentSection(page, 'controls');
  await page.getByLabel('Precision controls: tap/click a pod to command capture.').check();
  await page.getByRole('button', { name: 'Save parent settings', exact: true }).click();
  await expect(page.getByText('Parent settings saved.', { exact: true })).toBeVisible();
  await page.clock.runFor(1_000);
  await expect.poll(() => page.evaluate(() => [...(window as any).timingCloudRecords.values()].some(
    (record: any) => record.kind === 'settingsOps' && record.payload.field === 'precision' && record.payload.value === true,
  ))).toBe(true);
  await openParentSection(page, 'cloud');
  await expect(status).toHaveText('Uploads saved · downloads apply when you return to hangar');
  await page.getByRole('button', { name: 'Back to hangar', exact: true }).click();
  await page.clock.runFor(1_000);
  await expect(page.locator('.cloud-menu-status')).toHaveText('Synced');
});

test('a timed-out upload stays queued and manual retry completes after the connection recovers', async ({ page }) => {
  await openCloudParent(page);
  await page.evaluate(() => { (window as any).timingCloudFail = true; });
  await openParentSection(page, 'controls');
  await page.getByLabel('Precision controls: tap/click a pod to command capture.').check();
  await page.getByRole('button', { name: 'Save parent settings', exact: true }).click();
  await expect(page.getByText('Parent settings saved.', { exact: true })).toBeVisible();
  await page.clock.runFor(1_000);
  await openParentSection(page, 'cloud');
  await expect(page.locator('.cloud-settings [role="status"]')).toHaveText('Sync unavailable · changes saved on this device · 1 waiting');
  await expect(page.locator('.cloud-settings [role="alert"]')).toContainText('Cloud write did not finish within 30 seconds');
  await expect(page.locator('.cloud-settings')).toContainText('1 pending local entries');
  await page.evaluate(() => { (window as any).timingCloudFail = false; });
  await page.getByRole('button', { name: 'Sync now', exact: true }).click();
  await expect(page.locator('.cloud-settings [role="status"]')).toHaveText('Uploads saved · downloads apply when you return to hangar');
  await expect(page.locator('.cloud-settings')).toContainText('0 pending local entries');
  await expect(page.locator('.cloud-settings [role="alert"]')).toHaveCount(0);
});
