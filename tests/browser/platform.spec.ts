import { expect, test } from '@playwright/test';

async function openParentDeviceSettings(page: import('@playwright/test').Page) {
  const hold = page.getByRole('button', { name: 'Parent area · hold 3 seconds' });
  await hold.focus(); await page.keyboard.down('Space');
  await expect(page.getByRole('heading', { name: 'Words for the next adventure.' })).toBeVisible({ timeout: 4500 });
  await page.keyboard.up('Space');
  await page.locator('summary').filter({ hasText: /^Device and pilot settings$/ }).click();
  await expect(page.getByLabel('Device voice', { exact: true })).toBeVisible();
}

test('local profile and audio review survive a reload', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await openParentDeviceSettings(page);
  await expect(page.getByRole('heading', { name: /Your words · 7/ })).toBeVisible();
  await page.getByLabel('Pilot nickname (optional)').fill('Finnick');
  await page.getByLabel('I listened and the sample is clear.').check();
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expect(page.getByText('Settings saved on this device', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Back to hangar', exact: true }).click();
  await page.reload();
  await openParentDeviceSettings(page);
  await expect(page.getByLabel('Pilot nickname (optional)')).toHaveValue('Finnick');
  await expect(page.getByLabel('I listened and the sample is clear.')).toBeChecked();
  await page.screenshot({ path: testInfo.outputPath('flight-deck.png'), fullPage: true });
  expect(errors).toEqual([]);
});

test('saved audio file plays without a speech service', { tag: '@audio' }, async ({ page }) => {
  await page.goto('/'); await openParentDeviceSettings(page);
  await page.getByRole('button', { name: 'Play saved sample' }).click();
  await expect(page.getByText('Preview finished. Check that “class” sounded clear.', { exact: true })).toBeVisible();
  const clip = await page.request.get('/assets/audio/class-preview.wav');
  expect(clip.ok()).toBe(true);
  expect((await clip.body()).subarray(0, 4).toString()).toBe('RIFF');
});

test('available local device speech completes its preview', { tag: '@audio' }, async ({ page }) => {
  await page.goto('/'); await openParentDeviceSettings(page);
  await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  const localVoice = await page.evaluate(() => speechSynthesis.getVoices().find(voice => voice.localService && voice.lang === 'en-US')?.voiceURI);
  test.skip(!localVoice, 'This browser has no local US-English speech voice; device review is still required.');
  await page.getByLabel('Device voice', { exact: true }).selectOption(localVoice!);
  await page.getByRole('button', { name: 'Preview device voice' }).click();
  await expect(page.getByText('Preview finished. Check that “class” sounded clear.', { exact: true })).toBeVisible({ timeout: 16000 });
});

test('flight input, pause, resize, and focus work', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Activities', exact: true }).click();
  await page.getByRole('button', { name: 'Launch flight check' }).click();
  const surface = page.getByTestId('flight-area');
  await expect(surface).toHaveAttribute('data-ready', 'true');
  await surface.click({ position: { x: 100, y: 100 } });
  await expect(surface).toHaveAttribute('data-paused', 'false');
  await page.screenshot({ path: testInfo.outputPath('flight-check.png'), fullPage: true });
  const originalX = Number(await surface.getAttribute('data-ship-x'));
  if (testInfo.project.name === 'desktop-chromium') {
    await page.keyboard.down('d');
    await expect.poll(async () => Number(await surface.getAttribute('data-ship-x'))).toBeGreaterThan(originalX + 20);
    await page.keyboard.up('d');
  } else {
    const session = await page.context().newCDPSession(page);
    const box = (await surface.boundingBox())!;
    const x = box.x + box.width / 2, y = box.y + box.height * .75;
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 40, y }] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(async () => Number(await surface.getAttribute('data-ship-x'))).toBeGreaterThan(originalX + 20);
  }
  await page.getByRole('button', { name: 'Pause flight', exact: true }).click();
  await expect(surface).toHaveAttribute('data-paused', 'true');
  const pausedTime = await surface.getAttribute('data-active-ms');
  await page.waitForTimeout(250); // Observe a real pause interval rather than merely the pause flag.
  expect(await surface.getAttribute('data-active-ms')).toBe(pausedTime);
  await page.getByRole('button', { name: 'Resume flight', exact: true }).click();
  await surface.click({ position: { x: 100, y: 100 } });
  await expect(surface).toHaveAttribute('data-paused', 'false');
  // Simulate the visibility event; physical app switching remains a manual device check.
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(surface).toHaveAttribute('data-paused', 'true');
  await page.getByRole('button', { name: 'Pause flight', exact: true }).click();
  await page.getByRole('button', { name: 'Resume flight', exact: true }).click();
  await surface.focus();
  await expect(surface).toHaveAttribute('data-paused', 'true');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(surface).toHaveAttribute('data-paused', 'false');
  await page.setViewportSize({ width: 600, height: 850 });
  const canvasBox = await surface.locator('canvas').boundingBox();
  const surfaceBox = await surface.boundingBox();
  expect(canvasBox!.width).toBeLessThanOrEqual(surfaceBox!.width + 1);
  await page.getByRole('button', { name: 'Finish Flight check' }).click();
  await expect(surface).toHaveCount(0);
  expect(errors).toEqual([]);
});
