import { openParentSection } from './parent.helpers';
import { expect, test } from '@playwright/test';

test('the whole app stays in a centered portrait frame at wide and phone sizes', async ({ page }) => {
  for (const viewport of [{ width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 384, height: 693 }]) {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await expect(page.getByTestId('app-frame')).toBeVisible();
    const frame = await page.getByTestId('app-frame').boundingBox();
    expect(frame).not.toBeNull();
    expect(frame!.width / frame!.height).toBeLessThanOrEqual(9 / 16 + .01);
    expect(frame!.width).toBeGreaterThan(Math.min(viewport.width, viewport.height * 9 / 16) * .98);
    expect(Math.abs(frame!.x + frame!.width / 2 - viewport.width / 2)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test('wide desktop uses the portrait builder and scrollable Parent layout', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Build your ship', exact: true }).click();
  const frame = (await page.getByTestId('app-frame').boundingBox())!;
  const builder = (await page.locator('.builder-child').boundingBox())!;
  expect(builder.x).toBeGreaterThanOrEqual(frame.x - 1);
  expect(builder.width).toBeLessThanOrEqual(frame.width + 1);
  await expect(page.getByRole('button', { name: 'Back to hangar' })).toBeInViewport();
  await page.getByRole('button', { name: 'Back to hangar' }).click();
  await page.getByRole('button', { name: /Parent area/ }).click({ delay: 3100 });
  await expect(page.getByRole('heading', { name: 'Words for the next adventure.' })).toBeVisible();
  const scroller = page.locator('.app-shell');
  expect(await scroller.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
  await openParentSection(page, 'words');
  await page.locator('#parent-voice').scrollIntoViewIfNeeded();
  const voice = (await page.locator('#parent-voice').boundingBox())!;
  expect(voice.x).toBeGreaterThanOrEqual(frame.x);
  expect(voice.x + voice.width).toBeLessThanOrEqual(frame.x + frame.width);
  await openParentSection(page, 'backups');
  await page.locator('#word-list-import').scrollIntoViewIfNeeded();
  expect(await scroller.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
  const back = (await page.getByRole('button', { name: 'Back to hangar', exact: true }).boundingBox())!;
  expect(back.y).toBeGreaterThanOrEqual(frame.y);
  expect(back.y + back.height).toBeLessThan(frame.y + frame.height);
});
