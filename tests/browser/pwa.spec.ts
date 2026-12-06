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

test('Apply update switches to the waiting production-scope worker, reloads once, and keeps the local save', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Play mission' })).toBeVisible();
  await installAndControlWorker(page);
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('profiles', 'readwrite'), request = tx.objectStore('profiles').get('local-player');
      request.onsuccess = () => { tx.objectStore('profiles').put({ ...request.result, nickname: 'PWA-SAVE-RETAINED' }); };
      tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
    }); db.close();
  });
  await page.getByRole('button', { name: 'App settings' }).click();
  let mainNavigations = 0;
  page.on('request', request => { if (request.isNavigationRequest() && request.frame() === page.mainFrame()) mainNavigations++; });
  await page.evaluate(async () => { await navigator.serviceWorker.register('/sw-update-test.js', { scope: '/' }); });
  await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration('/'))?.waiting?.scriptURL), { timeout: 20000 }).toContain('/sw-update-test.js');
  await expect(page.getByRole('button', { name: 'Apply update' })).toBeEnabled();
  await Promise.all([
    page.waitForEvent('framenavigated', { predicate: frame => frame === page.mainFrame(), timeout: 20000 }),
    page.getByRole('button', { name: 'Apply update' }).click(),
  ]);
  await page.waitForLoadState('domcontentloaded');
  expect(await page.evaluate(() => (window as Window & { __WORDSHIP_PWA_BUILD__?: string }).__WORDSHIP_PWA_BUILD__)).toBe('update-v2');
  expect(mainNavigations).toBe(1);
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.scriptURL), { timeout: 10000 }).toContain('/sw-update-test.js');
  const nickname = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    const profile = await new Promise<any>(resolve => { const request = db.transaction('profiles').objectStore('profiles').get('local-player'); request.onsuccess = () => resolve(request.result); });
    db.close(); return profile.nickname;
  });
  expect(nickname).toBe('PWA-SAVE-RETAINED');
});

test('update check stays downloading until the generated production worker finishes installing', async ({ page }) => {
  await page.goto('/'); await installAndControlWorker(page);
  await page.getByRole('button', { name: 'App settings' }).click();
  await page.evaluate(async () => { await navigator.serviceWorker.register('/sw-update-delayed.js', { scope: '/' }); });
  await page.getByRole('button', { name: 'Check for updates' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Downloading an update' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Apply update' })).toBeEnabled({ timeout: 20000 });
  await expect(page.getByRole('status').filter({ hasText: 'An update is ready' })).toBeVisible();
});

test('a stalled update check times out, retries, and ignores its late completion', async ({ page }) => {
  await page.goto('/'); await installAndControlWorker(page);
  await page.getByRole('button', { name: 'App settings' }).click();
  await page.clock.install();
  await page.evaluate(() => {
    const original = ServiceWorkerRegistration.prototype.update;
    const controls = window as Window & { restoreUpdate?: () => void; finishOldUpdate?: () => void };
    controls.restoreUpdate = () => { ServiceWorkerRegistration.prototype.update = original; };
    ServiceWorkerRegistration.prototype.update = function () {
      return new Promise<ServiceWorkerRegistration>(resolve => { controls.finishOldUpdate = () => resolve(this); });
    };
  });
  await page.getByRole('button', { name: 'Check for updates' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Checking for an update' })).toBeVisible();
  await page.clock.fastForward(30100);
  await expect(page.getByRole('status').filter({ hasText: 'update check timed out' })).toBeVisible();
  await page.evaluate(() => (window as Window & { restoreUpdate?: () => void }).restoreUpdate?.());
  await page.getByRole('button', { name: 'Check for updates' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'WordShip is up to date.' })).toBeVisible();
  await page.evaluate(async () => {
    (window as Window & { finishOldUpdate?: () => void }).finishOldUpdate?.();
    await Promise.resolve(); await Promise.resolve();
  });
  await expect(page.getByRole('status').filter({ hasText: 'WordShip is up to date.' })).toBeVisible();
});

test('checking again recovers after initial offline-copy registration fails', async ({ page }) => {
  await page.addInitScript(() => {
    const original = ServiceWorkerContainer.prototype.register;
    const controls = window as Window & { restoreRegistration?: () => void };
    controls.restoreRegistration = () => { ServiceWorkerContainer.prototype.register = original; };
    ServiceWorkerContainer.prototype.register = () => Promise.reject(new Error('Simulated registration connection failure'));
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'App settings' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Offline support could not start' })).toBeVisible();
  await page.evaluate(() => (window as Window & { restoreRegistration?: () => void }).restoreRegistration?.());
  await page.getByRole('button', { name: 'Check for updates' }).click();
  await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration('/'))?.active?.state), { timeout: 20000 }).toBe('activated');
  await expect(page.getByRole('status').filter({ hasText: 'WordShip is up to date.' })).toBeVisible();
});

test('failed generated precache keeps the active offline copy and a later update can recover', async ({ page, context }) => {
  await page.goto('/'); await installAndControlWorker(page);
  await page.getByRole('button', { name: 'App settings' }).click();
  const activeBefore = await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL);
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration('/');
    (window as Window & { __failedWorkerState?: string }).__failedWorkerState = '';
    registration?.addEventListener('updatefound', () => {
      const worker = registration.installing;
      worker?.addEventListener('statechange', () => {
        (window as Window & { __failedWorkerState?: string }).__failedWorkerState = worker.state;
      });
    });
    await navigator.serviceWorker.register('/sw-update-failed.js', { scope: '/' });
  });
  await page.getByRole('button', { name: 'Check for updates' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'could not be downloaded' })).toBeVisible({ timeout: 20000 });
  await expect.poll(() => page.evaluate(() => (window as Window & { __failedWorkerState?: string }).__failedWorkerState)).toBe('redundant');
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.scriptURL)).toBe(activeBefore);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Play mission' })).toBeVisible();
  await context.setOffline(false);
  await page.getByRole('button', { name: 'App settings' }).click();
  await page.evaluate(async () => { await navigator.serviceWorker.register('/sw-update-delayed.js', { scope: '/' }); });
  await page.getByRole('button', { name: 'Check for updates' }).click();
  await expect(page.getByRole('button', { name: 'Apply update' })).toBeEnabled({ timeout: 20000 });
});

test('an update confirmed while hidden reloads once on foreground and releases the play lock', async ({ page }) => {
  await page.goto('/'); await installAndControlWorker(page);
  await page.getByRole('button', { name: 'App settings' }).click();
  await page.evaluate(async () => { await navigator.serviceWorker.register('/sw-update-test.js', { scope: '/' }); });
  await expect(page.getByRole('button', { name: 'Apply update' })).toBeEnabled({ timeout: 20000 });
  let mainNavigations = 0;
  page.on('request', request => { if (request.isNavigationRequest() && request.frame() === page.mainFrame()) mainNavigations++; });
  // Emulate a background/foreground event without relying on the headless OS window manager.
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' }); });
  await page.getByRole('button', { name: 'Apply update' }).click();
  await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration('/'))?.active?.state)).toBe('activated');
  await expect(page.getByRole('status').filter({ hasText: 'Update applied. Loading the new copy' })).toBeVisible();
  expect(mainNavigations).toBe(0);
  expect(await page.evaluate(async () => (await navigator.locks.query()).held?.some(lock => lock.name === 'wordship-play'))).toBe(true);
  await Promise.all([
    page.waitForEvent('framenavigated', { predicate: frame => frame === page.mainFrame(), timeout: 20000 }),
    page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
      document.dispatchEvent(new Event('visibilitychange'));
    }),
  ]);
  await page.waitForLoadState('domcontentloaded');
  expect(await page.evaluate(() => (window as Window & { __WORDSHIP_PWA_BUILD__?: string }).__WORDSHIP_PWA_BUILD__)).toBe('update-v2');
  expect(mainNavigations).toBe(1);
  await expect.poll(() => page.evaluate(async () => (await navigator.locks.query()).held?.some(lock => lock.name === 'wordship-play') ?? false)).toBe(false);
});

test('leaving App settings cancels a pending update reload and releases the play lock', async ({ page }) => {
  await page.goto('/'); await installAndControlWorker(page);
  await page.getByRole('button', { name: 'App settings' }).click();
  await page.evaluate(async () => { await navigator.serviceWorker.register('/sw-update-test.js', { scope: '/' }); });
  await expect(page.getByRole('button', { name: 'Apply update' })).toBeEnabled({ timeout: 20000 });
  let mainNavigations = 0;
  page.on('request', request => { if (request.isNavigationRequest() && request.frame() === page.mainFrame()) mainNavigations++; });
  await page.getByRole('button', { name: 'Apply update' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Preparing the update' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to hangar' }).click();
  await expect(page.getByRole('button', { name: 'Play mission' })).toBeVisible();
  await expect.poll(() => page.evaluate(async () => {
    const worker = (await navigator.serviceWorker.getRegistration('/'))?.active;
    return worker?.scriptURL.endsWith('/sw-update-test.js') && worker.state === 'activated';
  })).toBe(true);
  await expect.poll(() => page.evaluate(async () => (await navigator.locks.query()).held?.some(lock => lock.name === 'wordship-play') ?? false)).toBe(false);
  expect(mainNavigations).toBe(0);
});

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

test('a mission in another tab holds the play lock and blocks Apply update', async ({ page, context }) => {
  await page.goto('/'); await installAndControlWorker(page);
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
  await page.reload(); await page.getByRole('button', { name: 'Play mission' }).click();
  const mathMode = page.getByRole('button', { name: 'Math', exact: true });
  if (await mathMode.isVisible()) await mathMode.click();
  await page.getByRole('button', { name: 'Start math mission', exact: true }).click();
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'choice');

  const otherTab = await context.newPage();
  await otherTab.goto('/'); await expect(otherTab.getByRole('button', { name: 'Play mission' })).toBeVisible();
  await otherTab.getByRole('button', { name: 'App settings' }).click();
  await otherTab.evaluate(async () => { await navigator.serviceWorker.register('/sw-update-test.js', { scope: '/' }); });
  await expect.poll(() => otherTab.evaluate(async () => (await navigator.serviceWorker.getRegistration('/'))?.waiting?.scriptURL), { timeout: 20000 }).toContain('/sw-update-test.js');
  await expect(otherTab.getByRole('button', { name: 'Apply update' })).toBeEnabled();
  await otherTab.getByRole('button', { name: 'Apply update' }).click();
  await expect(otherTab.getByRole('status').filter({ hasText: 'mission is active in another tab' })).toBeVisible();
  expect(await otherTab.evaluate(async () => (await navigator.serviceWorker.getRegistration('/'))?.waiting?.scriptURL)).toContain('/sw-update-test.js');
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

test('narrator clips are not precached, but are kept after use and the active words warm for offline play', async ({ page, context }) => {
  await page.goto('/');
  await installAndControlWorker(page);
  const precache = await page.evaluate(async () => (await (await fetch('/sw.js')).text()).match(/PRECACHE_URLS = (\[.*?\]);/s)![1]);
  expect(JSON.parse(precache).some((url: string) => url.includes('/assets/voice/'))).toBe(false);
  // The app warms the active starter words and mission cues a few seconds after loading.
  await expect.poll(() => page.evaluate(async () => {
    const name = (await caches.keys()).find(key => key.startsWith('wordship-voice-'));
    return name ? (await (await caches.open(name)).keys()).map(request => new URL(request.url).pathname) : [];
  }), { timeout: 15000 }).toEqual(expect.arrayContaining(['/assets/voice/bella/words/class.mp3', '/assets/voice/bella/words/find.mp3']));
  await context.setOffline(true);
  const offline = await page.evaluate(async () => {
    const response = await fetch('/assets/voice/bella/words/class.mp3');
    return { ok: response.ok, size: (await response.arrayBuffer()).byteLength };
  });
  expect(offline.ok).toBe(true); expect(offline.size).toBeGreaterThan(500);
  await context.setOffline(false);
});
