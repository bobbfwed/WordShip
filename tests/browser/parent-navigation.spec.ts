import { openParentSection } from './parent.helpers';
import { expect, test, type Page } from '@playwright/test';

async function openParent(page: Page) {
  await page.goto('/');
  await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  const entry = page.getByRole('button', { name: /Parent area/ });
  await entry.focus();
  await page.keyboard.down('Space');
  await expect(page.getByRole('heading', { name: 'Words for the next adventure.', exact: true })).toBeVisible();
  await page.keyboard.up('Space');
  await openParentSection(page, 'cloud');
}

test('Parent toolbar stays visible on a phone viewport and returns to the hangar', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await openParent(page);

  const nav = page.getByRole('navigation', { name: 'Parent area navigation' });
  const back = page.getByRole('button', { name: 'Back to hangar', exact: true });
  const cloudHeading = page.getByRole('heading', { name: 'Cloud Sync', exact: true });
  await expect(nav).toBeVisible();
  await expect(back).toBeVisible();
  const frame = (await page.getByTestId('app-frame').boundingBox())!;
  const initial = await page.evaluate(() => {
    const toolbar = document.querySelector('.parent-navigation')!.getBoundingClientRect();
    const cloud = [...document.querySelectorAll('h1,h2,h3')].find(element => element.textContent?.trim() === 'Cloud Sync')!.getBoundingClientRect();
    const button = document.querySelector('.parent-navigation-back')!.getBoundingClientRect();
    return { toolbarBottom: toolbar.bottom, cloudTop: cloud.top, buttonWidth: button.width, buttonHeight: button.height };
  });
  expect(initial.cloudTop).toBeGreaterThan(initial.toolbarBottom);
  expect(initial.buttonWidth).toBeGreaterThanOrEqual(44);
  expect(initial.buttonHeight).toBeGreaterThanOrEqual(44);
  expect(initial.toolbarBottom).toBeLessThanOrEqual(frame.y + frame.height);
  const initialToolbar = await nav.boundingBox();
  expect(initialToolbar).not.toBeNull();
  expect(initialToolbar!.x).toBeGreaterThanOrEqual(frame.x);
  expect(initialToolbar!.x + initialToolbar!.width).toBeLessThanOrEqual(frame.x + frame.width);
  expect(initialToolbar!.y).toBeGreaterThanOrEqual(frame.y);

  const parentScroller = page.locator('.app-shell').filter({ has: page.locator('.parent-page') });
  expect(await parentScroller.evaluate(element => element.scrollHeight > element.clientHeight)).toBe(true);
  await parentScroller.evaluate(element => { element.scrollTop = element.scrollHeight; });
  await expect.poll(async () => parentScroller.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(true);
  await expect(nav).toBeVisible();
  await expect(back).toBeVisible();
  const scrolledToolbar = await nav.boundingBox();
  expect(scrolledToolbar).not.toBeNull();
  expect(scrolledToolbar!.x).toBeCloseTo(initialToolbar!.x, 0);
  expect(scrolledToolbar!.y).toBeCloseTo(initialToolbar!.y, 0);
  await expect(cloudHeading).not.toBeInViewport();
  const bottom = await back.boundingBox();
  expect(bottom).not.toBeNull();
  expect(bottom!.x).toBeGreaterThanOrEqual(frame.x);
  expect(bottom!.x + bottom!.width).toBeLessThanOrEqual(frame.x + frame.width);
  expect(bottom!.y).toBeGreaterThanOrEqual(frame.y);
  expect(bottom!.y + bottom!.height).toBeLessThanOrEqual(frame.y + frame.height);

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
  await openParentSection(page, 'backups');
  await page.locator('#word-list-import').setInputFiles({ name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  const back = page.getByRole('button', { name: 'Back to hangar', exact: true });
  await expect(back).toBeDisabled();
  await expect(back).toBeInViewport();
  const frame = (await page.getByTestId('app-frame').boundingBox())!;
  const backBox = (await back.boundingBox())!;
  expect(backBox.x).toBeGreaterThanOrEqual(frame.x);
  expect(backBox.x + backBox.width).toBeLessThanOrEqual(frame.x + frame.width);
  expect(backBox.y).toBeGreaterThanOrEqual(frame.y);
  expect(backBox.y + backBox.height).toBeLessThanOrEqual(frame.y + frame.height);
  await page.evaluate(() => (window as any).finishTransferRead());
  await expect(back).toBeEnabled();
  await back.click();
  await expect(page.getByRole('button', { name: 'Play mission' })).toBeVisible();
});
