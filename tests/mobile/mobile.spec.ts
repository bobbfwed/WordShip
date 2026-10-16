import { expect, test } from '@playwright/test';
import { seedMobileMission } from './helpers';

test('hangar and ship builder fit the emulated phone or tablet without clipping their touch controls', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  const hangar = await page.evaluate(() => ({ width: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth }));
  expect(hangar.scrollWidth).toBeLessThanOrEqual(hangar.width + 1);
  const play = page.getByRole('button', { name: 'Play mission' });
  expect(await play.evaluate(element => element.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
  await page.getByRole('button', { name: 'Build your ship', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Build your ship' })).toBeVisible();
  const layout = await page.evaluate(() => ({ width: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth }));
  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.width + 1);
  const tabs = page.getByRole('navigation', { name: 'Ship part categories' }).getByRole('button');
  await expect(tabs.first()).toBeVisible();
  expect(await tabs.evaluateAll(elements => Math.min(...elements.map(element => element.getBoundingClientRect().height)))).toBeGreaterThanOrEqual(44);
  await page.setViewportSize({ width: 320, height: 700 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
  expect(await tabs.evaluateAll(elements => Math.min(...elements.map(element => element.getBoundingClientRect().height)))).toBeGreaterThanOrEqual(44);
});

test('touch steering works while replay controls stay in place and the page does not scroll', async ({ page, context }, testInfo) => {
  test.skip(testInfo.project.name === 'iphone-webkit', 'Touch drag injection and OS-keyboard simulation are currently Chromium-only.');
  await seedMobileMission(page, 'words');
  const mission = page.getByTestId('word-mission');
  await expect(mission).toHaveAttribute('data-phase', 'choice');
  const surface = page.locator('[data-testid="mission-flight"]');
  const shipX = Number(await surface.getAttribute('data-ship-x'));
  await page.getByRole('button', { name: 'Replay', exact: true }).tap();
  await expect.poll(async () => Number(await surface.getAttribute('data-ship-x'))).toBe(shipX);
  await page.waitForTimeout(100);
  const box = (await surface.locator('canvas').boundingBox())!;
  const x = box.x + box.width * 0.55, y = box.y + box.height * 0.75;
  const cdp = await context.newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 35, y }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(async () => Math.abs(Number(await surface.getAttribute('data-ship-x')) - shipX)).toBeGreaterThan(20);
  const pageScroll = await page.evaluate(() => ({ y: scrollY, height: document.documentElement.scrollHeight, viewport: innerHeight }));
  expect(pageScroll.y).toBe(0);
  expect(pageScroll.height).toBeLessThanOrEqual(pageScroll.viewport + 1);

  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeVisible();
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: false }); document.dispatchEvent(new Event('visibilitychange')); });
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
});

test('spelling input events survive a background interruption without dropping accepted letters', async ({ page, context }, testInfo) => {
  test.skip(testInfo.project.name === 'iphone-webkit', 'Touch drag injection and OS-keyboard simulation are currently Chromium-only.');
  await seedMobileMission(page, 'spelling');
  const input = page.getByTestId('spelling-input');
  expect((await input.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  const cdp = await context.newCDPSession(page);
  await cdp.send('Input.insertText', { text: 'r' });
  await expect(page.locator('.spelling-letters span.filled')).toHaveCount(1);
  await expect(input).toHaveValue('r');
  await input.evaluate(field => {
    (window as any).mobileReadonlyAdded = 0;
    (window as any).mobileReadonlyObserver = new MutationObserver(records => {
      (window as any).mobileReadonlyAdded += records.filter(record => record.oldValue === null).length;
    });
    (window as any).mobileReadonlyObserver.observe(field, { attributes: true, attributeFilter: ['readonly'], attributeOldValue: true });
  });
  await cdp.send('Input.insertText', { text: 'x' });
  await expect(page.locator('.spelling-error')).toBeVisible();
  await expect(input).toHaveValue('r');
  await expect(input).toHaveJSProperty('readOnly', false);
  await expect(input).toBeFocused();
  expect(await page.evaluate(() => {
    (window as any).mobileReadonlyObserver.disconnect();
    return (window as any).mobileReadonlyAdded;
  })).toBe(0);
  await cdp.send('Input.insertText', { text: 'ru' });
  await expect(page.locator('.spelling-letters span.filled')).toHaveCount(1);
  await input.evaluate(element => element.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: new DataTransfer() })));
  await input.evaluate(element => {
    const field = element as HTMLInputElement;
    field.focus();
    field.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    field.value = 'rug';
    field.dispatchEvent(new InputEvent('beforeinput', { bubbles: true, cancelable: false, inputType: 'insertCompositionText', data: 'rug', isComposing: true }));
    field.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertCompositionText', data: 'rug', isComposing: true }));
    field.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
  });
  await expect(page.locator('.spelling-letters span.filled')).toHaveCount(1);
  await expect(input).toHaveValue('r');
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
  await expect(page.locator('.spelling-letters span.filled')).toHaveCount(0);
  await input.evaluate(element => {
    const field = element as HTMLInputElement;
    const before = (data: string) => field.dispatchEvent(new InputEvent('beforeinput', {
      bubbles: true, cancelable: false, inputType: 'insertCompositionText', data, isComposing: true,
    }));
    const update = (data: string, value: string) => {
      field.dispatchEvent(new CompositionEvent('compositionupdate', { bubbles: true, data }));
      before(data);
      field.value = value;
      field.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertCompositionText', data, isComposing: true }));
    };
    field.focus();
    field.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, data: '' }));
    update('r', 'r');
    update('ru', 'ru');
    field.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: 'ru' }));
    // Android keyboards may emit a final commit after the composing update.
    field.value = 'ru';
    field.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromComposition', data: 'ru' }));
  });
  await expect(page.locator('.spelling-letters span.filled')).toHaveCount(2);
  await expect(input).toHaveValue('ru');

  await input.evaluate(element => {
    const field = element as HTMLInputElement;
    field.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, data: '' }));
    field.dispatchEvent(new CompositionEvent('compositionupdate', { bubbles: true, data: '' }));
    field.value = 'r';
    field.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertCompositionText', data: null, isComposing: true }));
    field.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '' }));
  });
  await expect(input).toHaveValue('r');
  await cdp.send('Input.insertText', { text: 'u' });
  await expect(input).toHaveValue('ru');

  await page.evaluate(() => {
    const viewport = window.visualViewport!;
    Object.defineProperty(viewport, 'height', { configurable: true, value: 360 });
    Object.defineProperty(viewport, 'offsetTop', { configurable: true, value: 80 });
    viewport.dispatchEvent(new Event('resize'));
  });
  await expect.poll(() => page.locator('html').evaluate(element => getComputedStyle(element).getPropertyValue('--mobile-viewport-height').trim())).toBe('360px');
  await expect.poll(() => input.evaluate(element => {
    const panel = element.closest('.spelling-panel')!.getBoundingClientRect(), field = element.getBoundingClientRect();
    return field.top >= panel.top && field.bottom <= panel.bottom;
  })).toBe(true);
  const visibleBounds = await page.evaluate(() => {
    const panel = document.querySelector('[data-testid="spelling-panel"]')!.getBoundingClientRect();
    const field = document.querySelector('[data-testid="spelling-input"]')!.getBoundingClientRect();
    const visual = window.visualViewport!;
    return { top: visual.offsetTop, bottom: visual.offsetTop + visual.height, panelTop: panel.top, panelBottom: panel.bottom, fieldTop: field.top, fieldBottom: field.bottom };
  });
  expect(visibleBounds.panelTop).toBeGreaterThanOrEqual(visibleBounds.top - 1);
  expect(visibleBounds.panelBottom).toBeLessThanOrEqual(visibleBounds.bottom + 1);
  expect(visibleBounds.fieldTop).toBeGreaterThanOrEqual(visibleBounds.top - 1);
  expect(visibleBounds.fieldBottom).toBeLessThanOrEqual(visibleBounds.bottom + 1);
  expect(visibleBounds.fieldTop).toBeGreaterThanOrEqual(visibleBounds.panelTop);
  expect(visibleBounds.fieldBottom).toBeLessThanOrEqual(visibleBounds.panelBottom);
  const controls = await page.locator('.mission-hud button, .mission-controls button, .page-speech button').evaluateAll(elements => elements.map(element => {
    const box = element.getBoundingClientRect();
    return { top: box.top, bottom: box.bottom, width: box.width, height: box.height };
  }));
  expect(controls.every(box => box.top >= visibleBounds.top && box.bottom <= visibleBounds.bottom && box.width >= 44 && box.height >= 44)).toBe(true);
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeVisible();
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: false }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect(input).toHaveJSProperty('readOnly', false);
  expect(await page.locator('.spelling-letters span.filled').count()).toBe(2);
  await page.evaluate(() => {
    Reflect.deleteProperty(visualViewport!, 'height'); Reflect.deleteProperty(visualViewport!, 'offsetTop');
    visualViewport!.dispatchEvent(new Event('resize'));
  });
  await input.evaluate(element => {
    const field = element as HTMLInputElement;
    field.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, data: '' }));
    field.dispatchEvent(new CompositionEvent('compositionupdate', { bubbles: true, data: 'g' }));
    field.dispatchEvent(new InputEvent('beforeinput', { bubbles: true, cancelable: false,
      inputType: 'insertCompositionText', data: 'g', isComposing: true }));
    field.value = 'rug';
    field.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertCompositionText', data: 'g', isComposing: true }));
    field.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: 'g' }));
    field.value = 'rug';
    field.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromComposition', data: 'g' }));
  });
  await expect(page.getByLabel('1 Adventure Stars this mission', { exact: true })).toBeVisible();
});

test('installed production PWA finishes and saves a math question after offline relaunch', async ({ page, context }, testInfo) => {
  test.skip(testInfo.project.name !== 'small-android-chromium', 'Run the offline installation smoke once on the Android-shaped Chromium profile.');
  await page.goto('/');
  await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    if (!registration.active) await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('profiles', 'readwrite'), request = tx.objectStore('profiles').get('local-player');
      request.onsuccess = () => tx.objectStore('profiles').put({ ...request.result, subjectMode: 'math', precision: true,
        missionComposition: [{ subject: 'math', questions: 1 }], narrationVolume: 0,
        pageSpeech: { hangar: false, parent: false, preflight: false, mission: false, results: false },
        subjects: { enabled: { words: true, phonics: false, math: true, spelling: false },
          weights: { words: 0, phonics: 0, math: 1, spelling: 0 }, mathMax: 10, addition: true, subtraction: true, mathVisuals: false } });
      tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await page.reload(); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Play mission', exact: true }).click();
  await page.getByRole('button', { name: 'Start math mission', exact: true }).click();
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-subject', 'math');
  await context.setOffline(true);
  const equation = await page.locator('.mission-banner strong').innerText();
  const [left, right] = equation.match(/\d+/g)!.map(Number);
  const answer = equation.includes('+') ? left + right : left - right;
  await page.getByTestId('answer-pod').filter({ hasText: new RegExp(`^${answer}$`) }).tap();
  await expect(page.getByTestId('collected-star')).toBeVisible({ timeout: 20000 });
  await page.getByRole('button', { name: 'Finish now', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Nice collecting!' })).toBeVisible({ timeout: 15000 });
  await page.reload();
  await expect(page.getByRole('heading', { name: /A little practice/ })).toBeVisible();
  const stars = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    const rows = await new Promise<any[]>(resolve => {
      const request = db.transaction('inventory').objectStore('inventory').getAll(); request.onsuccess = () => resolve(request.result);
    });
    db.close(); return rows.find(row => row.profileId === 'local-player')?.lifetimeStars ?? 0;
  });
  expect(stars).toBe(1);
});
