import { expect, test, type Page } from '@playwright/test';
import { openParentSection } from './parent.helpers';

async function parent(page: Page) {
  await page.goto('/'); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /Parent area/ }).click({ delay: 3100 });
  await expect(page.locator('.parent-page')).toBeVisible();
}

for (const size of [{ width: 320, height: 568 }, { width: 384, height: 693 }, { width: 1280, height: 900 }]) {
  test(`all eight collapsed Parent headers fit at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size); await parent(page);
    const headers = page.locator('.parent-section > summary');
    await expect(headers).toHaveCount(8); await expect(page.locator('.parent-section[open]')).toHaveCount(0);
    const frame = (await page.getByTestId('app-frame').boundingBox())!;
    const nav = (await page.getByRole('navigation', { name: 'Parent area navigation' }).boundingBox())!;
    for (const header of await headers.all()) {
      await expect(header).toBeInViewport({ ratio: 1 });
      const box = (await header.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44); expect(box.y).toBeGreaterThanOrEqual(nav.y + nav.height);
      expect(box.x).toBeGreaterThanOrEqual(frame.x); expect(box.x + box.width).toBeLessThanOrEqual(frame.x + frame.width + 1);
    }
    expect(await page.locator('.app-shell').evaluate(element => element.scrollHeight <= element.clientHeight + 1)).toBe(true);
  });
}

test('switching sections keeps unsaved settings and only the chosen section opens', async ({ page }) => {
  await parent(page); await openParentSection(page, 'controls');
  await page.getByLabel('Precision controls: tap/click a pod to command capture.').check();
  await openParentSection(page, 'missions'); await expect(page.locator('.parent-section[open]')).toHaveCount(1);
  await openParentSection(page, 'controls'); await expect(page.getByLabel('Precision controls: tap/click a pod to command capture.')).toBeChecked();
  await page.locator('[data-parent-section="controls"] > summary').click();
  await expect(page.locator('.parent-section[open]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Save parent settings', exact: true }).click();
  await expect(page.getByText('Parent settings saved.', { exact: true })).toBeVisible();
  await parent(page); await openParentSection(page, 'controls');
  await expect(page.getByLabel('Precision controls: tap/click a pod to command capture.')).toBeChecked();
});

test('an open Words header stays reachable while scrolling and collapses back to the overview', async ({ page }) => {
  await page.setViewportSize({ width: 384, height: 693 }); await parent(page);
  const words = await openParentSection(page, 'words');
  await page.locator('.app-shell').evaluate(element => { element.scrollTop = 550; });
  const header = words.locator(':scope > summary'); await expect(header).toBeInViewport({ ratio: 1 });
  const nav = (await page.getByRole('navigation', { name: 'Parent area navigation' }).boundingBox())!, box = (await header.boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(nav.y + nav.height);
  await header.click(); await expect(page.locator('.parent-section[open]')).toHaveCount(0);
  await expect.poll(() => page.locator('.app-shell').evaluate(element => element.scrollTop)).toBe(0);
});

test('a mobile Parent tap reveals the padlock below it and opens a confirmed PIN dialog', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Mobile feature');
  await page.goto('/'); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  const entry = page.getByRole('button', { name: /Parent area/ });
  await entry.tap(); await expect(page.locator('.parent-page')).toHaveCount(0);
  const shortcut = page.getByRole('button', { name: 'Set play lock', exact: true });
  await expect(shortcut).toBeVisible();
  const icon = (await entry.boundingBox())!, padlock = (await shortcut.boundingBox())!;
  expect(padlock.y).toBeGreaterThanOrEqual(icon.y + icon.height);
  await shortcut.tap(); const dialog = page.getByRole('dialog', { name: 'Lock play', exact: true });
  await expect(dialog).toBeVisible(); await expect(dialog.getByLabel('Set play lock code', { exact: true })).toBeFocused();
  await dialog.getByLabel('Set play lock code', { exact: true }).fill('0072');
  await dialog.getByLabel('Confirm play lock code', { exact: true }).fill('0073');
  await expect(dialog.getByRole('button', { name: 'Lock play', exact: true })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  expect(await page.evaluate(() => localStorage.getItem('wordship-mobile-play-lock'))).toBeNull();
  await entry.tap(); await shortcut.tap();
  await dialog.getByLabel('Set play lock code', { exact: true }).fill('0072');
  await dialog.getByLabel('Confirm play lock code', { exact: true }).fill('0072');
  await dialog.getByRole('button', { name: 'Lock play', exact: true }).tap();
  await expect(dialog).toHaveCount(0); await expect(page.getByText('Play locked', { exact: true })).toBeVisible();
  await entry.tap(); await page.locator('.parent-lock-shortcut').getByRole('button', { name: 'Unlock play', exact: true }).tap();
  await expect(page.getByRole('dialog', { name: 'Unlock play', exact: true })).toBeVisible();
});

test('a mobile hold still enters Parent without leaving the shortcut open', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Mobile feature'); await parent(page);
  await expect(page.locator('.parent-lock-shortcut')).toHaveCount(0);
});

test('the mobile shortcut pauses flight during PIN setup and cancel resumes without enabling a lock', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Mobile feature');
  await page.goto('/'); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Activities', exact: true }).click();
  await page.getByRole('button', { name: 'Launch flight check', exact: true }).click();
  const flight = page.getByTestId('flight-area'); await expect(flight).toHaveAttribute('data-ready', 'true'); await flight.tap();
  await page.getByRole('button', { name: /Parent area/ }).tap(); await page.getByRole('button', { name: 'Set play lock', exact: true }).tap();
  await expect(flight).toHaveAttribute('data-paused', 'true');
  const elapsed = await flight.getAttribute('data-active-ms'); await page.waitForTimeout(350);
  expect(await flight.getAttribute('data-active-ms')).toBe(elapsed);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(flight).toHaveAttribute('data-paused', 'false');
  await expect.poll(async () => Number(await flight.getAttribute('data-active-ms'))).toBeGreaterThan(Number(elapsed));
  expect(await page.evaluate(() => localStorage.getItem('wordship-mobile-play-lock'))).toBeNull();
});
