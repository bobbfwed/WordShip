import { expect, test } from '@playwright/test';

test('first launch prepares the offline copy without opening App settings', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Play mission' })).toBeEnabled();
  await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration('/'))?.active?.state), { timeout: 20000 }).toBe('activated');
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true); await page.reload();
  await expect(page.getByRole('button', { name: 'Play mission' })).toBeEnabled();
  await page.getByRole('button', { name: 'Build your ship', exact: true }).click();
  await expect(page.getByTestId('builder-preview')).toBeVisible();
});

async function installAndControlWorker(page: import('@playwright/test').Page) {
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    if (!registration.active) await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
}

test('a math mission finishes and saves after the browser goes offline', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Play mission' })).toBeVisible();
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest');
  const icon = await page.request.get('/icons/icon-192.png');
  expect(icon.ok()).toBe(true);
  expect((await icon.body()).subarray(1, 4).toString()).toBe('PNG');
  await installAndControlWorker(page);

  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('profiles', 'readwrite'), request = tx.objectStore('profiles').get('local-player');
      request.onsuccess = () => tx.objectStore('profiles').put({ ...request.result, subjectMode: 'math', precision: true, missionComposition: [{ subject: 'math', questions: 1 }],
        narrationVolume: 0, pageSpeech: { hangar: false, parent: false, preflight: false, mission: false, results: false },
        subjects: { enabled: { words: true, phonics: true, math: true, spelling: false }, weights: { words: 0.6, phonics: 0.2, math: 0.2, spelling: 0 }, mathMax: 10, addition: true, subtraction: true, mathVisuals: true } });
      tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await page.reload();
  await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Play mission' })).toBeEnabled();
  await page.getByRole('button', { name: 'Play mission' }).click();
  const mathMode = page.getByRole('button', { name: 'Math', exact: true });
  if (await mathMode.isVisible()) await mathMode.click();
  await expect(mathMode).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Start math mission', exact: true }).click();
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-subject', 'math');
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'choice');
  await expect(page.getByTestId('answer-pod')).toHaveCount(4);
  await context.setOffline(true);
  const equation = await page.locator('.mission-banner strong').innerText();
  const [a, b] = equation.match(/\d+/g)!.map(Number);
  const correct = equation.includes('+') ? a + b : a - b;
  await page.getByTestId('answer-pod').filter({ hasText: new RegExp(`^${correct}$`) }).click({ force: true });
  await expect(page.getByTestId('collected-star')).toBeVisible({ timeout: 20000 });
  await page.getByRole('button', { name: 'Finish now', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Nice collecting!' })).toBeVisible({ timeout: 15000 });
  await page.reload();
  await expect(page.getByRole('button', { name: 'Play mission' })).toBeVisible();
  const savedStars = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    const rows = await new Promise<any[]>(resolve => { const request = db.transaction('inventory').objectStore('inventory').getAll(); request.onsuccess = () => resolve(request.result); });
    db.close(); return rows.find(row => row.profileId === 'local-player')?.lifetimeStars ?? 0;
  });
  expect(savedStars).toBe(1);
});

test('a waiting app update does not replace the active mission worker', async ({ page }) => {
  await page.goto('/');
  await installAndControlWorker(page);
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    await new Promise<void>(resolve => {
      const tx = db.transaction('profiles', 'readwrite'), request = tx.objectStore('profiles').get('local-player');
      request.onsuccess = () => tx.objectStore('profiles').put({ ...request.result, subjectMode: 'math', precision: true, missionComposition: [{ subject: 'math', questions: 1 }], narrationVolume: 0,
        pageSpeech: { hangar: false, parent: false, preflight: false, mission: false, results: false },
        subjects: { enabled: { words: true, phonics: true, math: true, spelling: false }, weights: { words: 0.6, phonics: 0.2, math: 0.2, spelling: 0 }, mathMax: 10, addition: true, subtraction: true, mathVisuals: true } });
      tx.oncomplete = () => resolve();
    }); db.close();
  });
  await page.reload(); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Play mission' }).click();
  const mathMode = page.getByRole('button', { name: 'Math', exact: true });
  if (await mathMode.isVisible()) await mathMode.click();
  await page.getByRole('button', { name: 'Start math mission', exact: true }).click();
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'choice');
  const firstWorker = await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL);

  await page.evaluate(async () => {
    await navigator.serviceWorker.register('/sw-update-test.js', { scope: '/' });
  });
  await expect.poll(() => page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration('/'))?.waiting)), { timeout: 15000 }).toBe(true);
  expect(await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL)).toBe(firstWorker);
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration('/'))?.waiting?.scriptURL)).toContain('/sw-update-test.js');
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'choice');
});

test('the installed worker bypasses same-origin authentication helpers and callback queries', async ({ page, context }) => {
  await page.goto('/'); await installAndControlWorker(page);
  await context.route('**/__/auth/handler', route => route.fulfill({ contentType: 'text/html', body: '<p>Authentication helper from network</p>' }));
  await page.goto('/__/auth/handler');
  await expect(page.getByText('Authentication helper from network', { exact: true })).toBeVisible();
  await context.route('**/?state=private-callback', route => route.fulfill({ contentType: 'text/html', body: '<p>Private callback from network</p>' }));
  await page.goto('/?state=private-callback');
  await expect(page.getByText('Private callback from network', { exact: true })).toBeVisible();
  const keys = await page.evaluate(async () => (await Promise.all((await caches.keys()).map(async name => (await (await caches.open(name)).keys()).map(request => request.url)))).flat());
  expect(keys.some(key => key.includes('/__/auth') || key.includes('private-callback'))).toBe(false);
});
