import { expect, test, type Page } from '@playwright/test';

async function openParent(page: Page) {
  await page.goto('/');
  await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  const entry = page.getByRole('button', { name: /Parent area/ });
  await entry.focus();
  await page.keyboard.down('Space');
  await expect(page.getByRole('heading', { name: 'Cloud Sync', exact: true })).toBeVisible();
  await page.keyboard.up('Space');
}

test('Parent toolbar stays visible on a phone viewport and returns to the hangar', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await openParent(page);

  const nav = page.getByRole('navigation', { name: 'Parent area navigation' });
  const back = page.getByRole('button', { name: 'Back to hangar', exact: true });
  const cloudHeading = page.getByRole('heading', { name: 'Cloud Sync', exact: true });
  await expect(nav).toBeVisible();
  await expect(back).toBeVisible();
  const initial = await page.evaluate(() => {
    const toolbar = document.querySelector('.parent-navigation')!.getBoundingClientRect();
    const cloud = [...document.querySelectorAll('h1,h2,h3')].find(element => element.textContent?.trim() === 'Cloud Sync')!.getBoundingClientRect();
    const button = document.querySelector('.parent-navigation-back')!.getBoundingClientRect();
    return { toolbarBottom: toolbar.bottom, cloudTop: cloud.top, buttonWidth: button.width, buttonHeight: button.height };
  });
  expect(initial.cloudTop).toBeGreaterThan(initial.toolbarBottom);
  expect(initial.buttonWidth).toBeGreaterThanOrEqual(44);
  expect(initial.buttonHeight).toBeGreaterThanOrEqual(44);

  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect.poll(async () => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await expect(nav).toBeVisible();
  await expect(back).toBeVisible();
  await expect(cloudHeading).not.toBeInViewport();
  const bottom = await back.boundingBox();
  expect(bottom).not.toBeNull();
  expect(bottom!.y).toBeGreaterThanOrEqual(0);
  expect(bottom!.y + bottom!.height).toBeLessThanOrEqual(667);

  await back.click();
  await expect(page.getByRole('button', { name: 'Play mission' })).toBeVisible();
});

test('persistent Parent Back waits for an in-progress file transfer', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await openParent(page);
  // Hold file validation at the I/O boundary so navigation cannot unmount the editor mid-transfer.
  await page.evaluate(() => {
    const read = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = function () {
      return new Promise<ArrayBuffer>(resolve => {
        (window as any).finishTransferRead = async () => resolve(await read.call(this));
      });
    };
  });
  await page.locator('#word-list-import').setInputFiles({ name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  const back = page.getByRole('button', { name: 'Back to hangar', exact: true });
  await expect(back).toBeDisabled();
  await expect(back).toBeInViewport();
  await page.evaluate(() => (window as any).finishTransferRead());
  await expect(back).toBeEnabled();
  await back.click();
  await expect(page.getByRole('button', { name: 'Play mission' })).toBeVisible();
});
