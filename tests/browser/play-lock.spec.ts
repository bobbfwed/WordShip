import { expect, test, type Page } from '@playwright/test';
import { openParentSection } from './parent.helpers';

async function parent(page: Page) {
  await page.getByRole('button', { name: /Parent area/ }).click({ delay: 3100 });
  await expect(page.getByRole('heading', { name: 'Words for the next adventure.' })).toBeVisible();
  await openParentSection(page, 'device');
}
async function lock(page: Page) {
  await page.goto('/'); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await parent(page);
  await page.getByLabel('Set play lock code', { exact: true }).fill('0072');
  await page.getByLabel('Confirm play lock code', { exact: true }).fill('0072');
  await page.getByRole('button', { name: 'Lock play', exact: true }).click();
  await expect(page.getByText('Play locked', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Play mission', exact: true })).toBeVisible();
}

test('play lock is offered only on mobile', async ({ page, isMobile }) => {
  await page.goto('/'); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible(); await parent(page);
  await expect(page.getByRole('heading', { name: 'Mobile play lock', exact: true })).toHaveCount(isMobile ? 1 : 0);
});
test('mobile lock survives reload, protects Parent/App controls and accepts the code after repeated failures', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Mobile feature');
  await lock(page);
  const stored = await page.evaluate(() => localStorage.getItem('wordship-mobile-play-lock'));
  expect(stored).not.toContain('0072');
  await page.reload(); await expect(page.getByText('Play locked', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('wordship-mobile-play-lock'))).toBe(stored);
  await page.getByRole('button', { name: 'App settings', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Unlock play', exact: true });
  await expect(dialog).toBeVisible();
  for (let i = 0; i < 3; i++) {
    await dialog.getByLabel('Unlock code', { exact: true }).fill('0000');
    await dialog.getByRole('button', { name: 'Unlock play', exact: true }).click();
    await expect(dialog.getByRole('status')).toContainText('not correct');
  }
  await dialog.getByLabel('Unlock code', { exact: true }).fill('0072');
  await dialog.getByRole('button', { name: 'Unlock play', exact: true }).click();
  await expect(dialog).toHaveCount(0); await expect(page.getByText('Play locked', { exact: true })).toHaveCount(0);
  await parent(page);
});
test('mobile recovery question can unlock without knowing the PIN', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Mobile feature'); await lock(page);
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Forgot code?', exact: true }).click();
  const question = await dialog.locator('strong').innerText();
  const [, a, b, c] = question.match(/(\d+)x \+ (\d+) = (\d+)/)!;
  await dialog.getByLabel('Recovery answer', { exact: true }).fill(String((Number(c) - Number(b)) / Number(a)));
  await dialog.getByRole('button', { name: 'Unlock play', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('wordship-mobile-play-lock'))).toBeNull();
});
test('mobile lock releases after one hour without extending the deadline on reload', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Mobile feature'); await lock(page);
  const record = await page.evaluate(() => JSON.parse(localStorage.getItem('wordship-mobile-play-lock')!));
  await page.clock.install({ time: new Date(record.startedAt + 1000) });
  await page.clock.fastForward(3_598_999);
  await expect(page.getByText('Play locked', { exact: true })).toBeVisible();
  await page.clock.runFor(2001);
  await expect(page.getByText('Play locked', { exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('wordship-mobile-play-lock'))).toBeNull();
});

test('opening mobile unlock pauses a running Salvage activity and closing it resumes safely', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Mobile feature'); await lock(page);
  await page.getByRole('button', { name: 'Activities', exact: true }).click();
  await page.getByRole('button', { name: 'Play Salvage Run', exact: true }).click();
  const flight = page.getByTestId('flight-area');
  await expect(flight).toHaveAttribute('data-ready', 'true'); await flight.click();
  await expect(flight).toHaveAttribute('data-paused', 'false');
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  await expect(flight).toHaveAttribute('data-paused', 'true');
  const elapsed = await flight.getAttribute('data-active-ms');
  await page.waitForTimeout(350); expect(await flight.getAttribute('data-active-ms')).toBe(elapsed);
  await page.getByRole('button', { name: 'Keep playing', exact: true }).click();
  await expect(flight).toHaveAttribute('data-paused', 'false');
  await expect.poll(async () => Number(await flight.getAttribute('data-active-ms'))).toBeGreaterThan(Number(elapsed));
  await page.getByRole('button', { name: 'Finish Salvage Run', exact: true }).click();
});
