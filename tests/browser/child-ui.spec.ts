import { openParentSection } from './parent.helpers';
import { expect, test, type Page } from '@playwright/test';

async function fits(page: Page) {
  const geometry = await page.evaluate(() => {
    const frame = document.querySelector<HTMLElement>('[data-testid="app-frame"]')!.getBoundingClientRect();
    const controls = [...document.querySelectorAll('button, .mixed-chip')].filter(element => element.getClientRects().length && getComputedStyle(element).visibility !== 'hidden');
    // Carousel cards intentionally extend beyond their contained horizontal viewport.
    const outside = controls.filter(element => {
      const r = element.getBoundingClientRect(), carousel = element.closest('.part-grid');
      if (carousel) { const c = carousel.getBoundingClientRect(); return r.top < c.top - 1 || r.bottom > c.bottom + 1 || c.left < frame.left - 1 || c.right > frame.right + 1 || c.top < frame.top - 1 || c.bottom > frame.bottom + 1; }
      return r.left < frame.left - 1 || r.top < frame.top - 1 || r.right > frame.right + 1 || r.bottom > frame.bottom + 1;
    });
    return {
      documentScrollX: document.documentElement.scrollWidth - innerWidth,
      documentScrollY: document.documentElement.scrollHeight - innerHeight,
      outside: outside.map(element => element.getAttribute('aria-label') || element.textContent),
      small: controls.filter(element => { const r = element.getBoundingClientRect(); return r.width < 43 || r.height < 43; }).map(element => element.getAttribute('aria-label') || element.textContent),
    };
  });
  expect(geometry).toEqual({ documentScrollX: 0, documentScrollY: 0, outside: [], small: [] });
}

test('child menus and every builder category fit small phones, tablets and desktop', async ({ page }, testInfo) => {
  test.setTimeout(90000);
  await page.goto('/'); await expect(page.getByRole('button', { name: 'Play mission' })).toBeEnabled();
  for (const viewport of [{ width: 320, height: 568 }, { width: 384, height: 693 }, { width: 768, height: 1024 }, { width: 1280, height: 720 }]) {
    await page.setViewportSize(viewport);
    await fits(page);
    await page.getByRole('button', { name: 'Build your ship', exact: true }).click();
    const frame = (await page.getByTestId('app-frame').boundingBox())!;
    const preview = (await page.getByTestId('builder-preview').boundingBox())!;
    expect(preview.width).toBeGreaterThan(frame.width * .7);
    expect(preview.x).toBeGreaterThanOrEqual(frame.x);
    expect(preview.x + preview.width).toBeLessThanOrEqual(frame.x + frame.width);
    for (const slot of ['hull', 'wings', 'weapon', 'power', 'map', 'paint', 'decal', 'canopy', 'nozzle', 'trail', 'paintAccent']) {
      await page.locator(`.builder-tabs button[data-slot="${slot}"]`).click();
      await fits(page);
      const last = page.locator('.part-grid button[data-item-id]').last();
      await last.scrollIntoViewIfNeeded(); await expect(last).toBeInViewport(); await fits(page);
    }
    if (viewport.width === 384) await page.screenshot({ path: testInfo.outputPath('phone-builder.png') });
    await page.getByRole('button', { name: 'Back to hangar' }).click();
    for (const name of ['Activities', 'Collection', 'App settings']) {
      await page.getByRole('button', { name, exact: true }).click(); await fits(page);
      await page.getByRole('button', { name: 'Back to hangar' }).click();
    }
    await page.getByRole('button', { name: 'Play mission' }).click(); await fits(page);
    await page.getByRole('button', { name: 'Back to hangar' }).click();
    if (viewport.width === 384) await page.screenshot({ path: testInfo.outputPath('phone-home.png') });
  }
});

test('touch Parent hold suppresses selection, cancels drift, and opens only after a full hold', async ({ page, context }) => {
  await page.setViewportSize({ width: 384, height: 693 });
  await page.goto('/'); await expect(page.getByRole('button', { name: 'Play mission' })).toBeEnabled();
  const button = page.getByRole('button', { name: /Parent area/ }), session = await context.newCDPSession(page);
  const box = (await button.boundingBox())!, x = box.x + box.width / 2, y = box.y + box.height / 2;
  await session.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await page.waitForTimeout(300);
  await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - 30, y }] });
  await page.waitForTimeout(2900);
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(page.getByRole('button', { name: 'Play mission' })).toBeVisible();
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.waitForTimeout(3100);
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(page.getByRole('button', { name: 'Play mission' })).toBeVisible();
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await expect(page.getByRole('heading', { name: 'Words for the next adventure.' })).toBeVisible({ timeout: 4500 });
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  expect(await page.evaluate(() => getSelection()?.toString())).toBe('');
  await openParentSection(page, 'words');
  const parentScroll = page.locator('.app-shell').filter({ has: page.locator('.parent-page') });
  expect(await parentScroll.evaluate(element => element.scrollHeight > element.clientHeight)).toBe(true);
  await parentScroll.evaluate(element => { element.scrollTop = element.scrollHeight; });
  await expect.poll(() => parentScroll.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(true);
});

test('long parent compositions and missing audio fit, and reduced effects calm the home scene', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => Object.defineProperty(speechSynthesis, 'getVoices', { value: () => [] }));
  await page.goto('/'); await expect(page.getByRole('button', { name: 'Play mission' })).toBeEnabled();
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('profiles', 'readwrite'), request = tx.objectStore('profiles').get('local-player');
      request.onsuccess = () => tx.objectStore('profiles').put({ ...request.result, reducedEffects: true, narrationVolume: 0, subjectMode: 'mixed',
        missionComposition: Array.from({ length: 20 }, (_, index) => ({ subject: ['words', 'phonics', 'math', 'spelling'][index % 4], questions: 1 })),
        subjects: { enabled: { words: true, phonics: true, math: true, spelling: true }, weights: { words: 1, phonics: 1, math: 1, spelling: 1 }, mathMax: 10, addition: true, subtraction: true } });
      tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
    }); db.close();
  });
  await page.reload(); await expect(page.getByRole('button', { name: 'Play mission' })).toBeEnabled();
  await expect(page.locator('.hangar-sky')).toHaveCSS('animation-name', 'none');
  await expect(page.locator('.hangar-ship')).toHaveCSS('animation-name', 'none');
  await page.getByRole('button', { name: 'Play mission' }).click(); await fits(page);
  await expect(page.getByRole('button', { name: 'Start mixed mission' })).toBeDisabled();
  await expect(page.locator('.mission-order .sr-only')).toContainText('1 words → 1 sounds → 1 math → 1 spelling');
  await page.getByRole('button', { name: 'Continue with Math only' }).click(); await fits(page);
  await expect(page.getByRole('button', { name: 'Start math mission' })).toBeEnabled();
});

test('math mission, results and flight remain on one small screen', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(speechSynthesis, 'getVoices', { value: () => [] }));
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/'); await expect(page.getByRole('button', { name: 'Play mission' })).toBeEnabled();
  await page.getByRole('button', { name: 'Play mission' }).click();
  await page.getByRole('button', { name: 'Math', exact: true }).click();
  await page.getByRole('button', { name: 'Start math mission' }).click();
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'choice'); await fits(page);
  await page.getByRole('button', { name: 'Pause', exact: true }).click(); await fits(page);
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await page.getByRole('button', { name: 'Finish now', exact: true }).last().click();
  await expect(page.getByRole('heading', { name: /Nice collecting/ })).toBeVisible(); await fits(page);
  await page.getByRole('button', { name: /Done/ }).click();
  await page.getByRole('button', { name: 'Activities', exact: true }).click();
  await page.getByRole('button', { name: 'Launch flight check' }).click();
  await expect(page.getByTestId('flight-area')).toHaveAttribute('data-ready', 'true');
  await expect(page.getByTestId('flight-area')).toBeVisible();
  expect((await page.getByTestId('flight-area').boundingBox())!.height).toBeGreaterThan(200); await fits(page);
  await page.getByRole('button', { name: 'Back to hangar' }).click();
  await expect(page.getByTestId('flight-area')).toHaveCount(0);
});
