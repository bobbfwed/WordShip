import { expect, test, type Page } from '@playwright/test';

async function seedPilot(page: Page, stars: number, salvage = 0) {
  await page.addInitScript(() => {
    const voice = { voiceURI: 'progress-local', name: 'Progress fixture', lang: 'en-US', localService: true, default: true };
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: class { constructor(public text: string) {} } });
    Object.defineProperty(speechSynthesis, 'getVoices', { value: () => [voice] }); Object.defineProperty(speechSynthesis, 'cancel', { value: () => {} });
    Object.defineProperty(speechSynthesis, 'speak', { value: (utterance: SpeechSynthesisUtterance) => setTimeout(() => utterance.onend?.(new Event('end') as SpeechSynthesisEvent), 40) });
  });
  await page.goto('/'); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await page.evaluate(async ({ stars, salvage }) => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['inventory', 'profiles', 'words'], 'readwrite');
      const saved = tx.objectStore('inventory').get('local-player');
      saved.onsuccess = () => tx.objectStore('inventory').put({ ...saved.result, profileId: 'local-player', lifetimeStars: stars, starAdjustment: stars, salvage, ownedParts: [], ownedCosmetics: [] });
      const profile = tx.objectStore('profiles').get('local-player');
      profile.onsuccess = () => tx.objectStore('profiles').put({ ...profile.result, subjectMode: 'words', voiceURI: 'progress-local', precision: true,
        reducedEffects: false, missionComposition: [{ subject: 'words', questions: 5 }],
        pageSpeech: { hangar: false, flight: false, preflight: false, mission: false, results: false } });
      const words = tx.objectStore('words').getAll(); words.onsuccess = () => words.result.forEach(word => tx.objectStore('words').put({ ...word,
        active: word.normalizedText === 'class', audioStatus: 'approved_tts:progress-local' }));
      tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
    }); db.close();
  }, { stars, salvage });
  await page.reload(); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
}
async function openBuilder(page: Page) { await page.getByRole('button', { name: 'Build your ship', exact: true }).click(); }
async function choose(page: Page, name: string) {
  const button = page.getByRole('button', { name: new RegExp(`^${name},`) });
  await button.click(); await expect(button).toHaveAttribute('aria-pressed', 'true'); await expect(button).toBeEnabled();
}
async function inventory(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    const saved = await new Promise<any>(resolve => { const request = db.transaction('inventory').objectStore('inventory').get('local-player'); request.onsuccess = () => resolve(request.result); });
    db.close(); return saved;
  });
}

test('Titan, Prism and Magma preserve answer protection and queued Magnet in combat', async ({ page }, testInfo) => {
  test.setTimeout(60000); await seedPilot(page, 110, 30); await openBuilder(page);
  for (const name of ['Titan', 'Prism beam', 'Large decorative exhaust', 'Magma Station', 'Pickup magnet']) await choose(page, name);
  await page.reload(); await openBuilder(page);
  await expect(page.getByTestId('builder-preview').locator('img')).toHaveAttribute('src', /titan-classic-silver-none-prism/);
  await page.getByRole('button', { name: 'Back to hangar', exact: true }).click();
  await page.getByRole('button', { name: 'Play mission' }).click(); await page.getByRole('button', { name: 'Start teaching practice' }).click();
  const mission = page.getByTestId('word-mission'), flight = page.getByTestId('mission-flight');
  for (let i = 0; i < 3; i++) {
    await expect(mission).toHaveAttribute('data-phase', 'assist'); await expect(flight).toHaveAttribute('data-active-shots', '0'); await expect(flight).toHaveAttribute('data-gate', 'none');
    await page.locator('.modeled-pod').click(); await expect(mission).toHaveAttribute('data-phase', 'burst'); await expect(flight).toHaveAttribute('data-gate', 'warning');
    await expect.poll(async () => Number(await flight.getAttribute('data-active-shots'))).toBeGreaterThan(0); await expect(flight).toHaveAttribute('data-gate', 'moving');
    if (!i) await page.screenshot({ path: testInfo.outputPath('titan-prism-magma.png') });
  }
  await expect(mission).toHaveAttribute('data-phase', 'assist'); await page.getByRole('button', { name: 'Power 3/3', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Power queued', exact: true })).toBeVisible(); await expect(flight).toHaveAttribute('data-power-effect', 'none');
  await page.locator('.modeled-pod').click(); await expect(mission).toHaveAttribute('data-phase', 'burst'); await expect(flight).toHaveAttribute('data-power-effect', 'magnet');
  await page.getByRole('button', { name: 'Finish now', exact: true }).click(); await expect(page.getByText('✦ 4 Adventure Stars', { exact: true })).toBeVisible();
  expect((await inventory(page)).lifetimeStars).toBe(114);
});

test('standalone builder shows accurate locked previews and live effects on desktop and touch', async ({ page }, testInfo) => {
  await seedPilot(page, 0);
  await expect(page.getByRole('progressbar', { name: 'Progress toward Twin cannon' })).toHaveAttribute('value', '0');
  await expect(page.getByRole('progressbar', { name: 'Progress toward Sunrise paint' })).toHaveAttribute('value', '0');
  await expect(page.locator('.progress-rails .part-paint img')).toHaveAttribute('src', /sunrise/);
  await openBuilder(page); await expect(page.getByRole('heading', { name: 'Build your ship', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Comet,/ })).toBeDisabled(); await expect(page.getByRole('button', { name: /^Twin cannon,/ })).toBeDisabled();
  await expect(page.locator('.part-card')).toHaveCount(22);
  expect(await page.locator('.part-card').evaluateAll(cards => cards.every(card => !!card.querySelector('img, svg')))).toBe(true);
  expect(await page.locator('.part-card img').evaluateAll(images => images.every(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
  const preview = page.getByTestId('builder-preview');
  expect(await preview.locator('.builder-weapon').evaluate(element => getComputedStyle(element).animationName)).not.toBe('none');
  expect(await preview.locator('.builder-aura').evaluate(element => getComputedStyle(element).animationName)).not.toBe('none');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('standalone-builder.png'), fullPage: true });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await preview.locator('.builder-aura').evaluate(element => getComputedStyle(element).animationName)).toBe('none');
});

test('answer rewards unlock a map while cosmetic progress remains on Salvage and equipment saves immediately', async ({ page }) => {
  await seedPilot(page, 14, 12); await openBuilder(page); await choose(page, 'Sunrise paint'); await choose(page, 'Twin cannon');
  await expect(page.getByRole('button', { name: /^Ice Ring,/ })).toBeDisabled();
  await page.getByRole('button', { name: 'Back to hangar', exact: true }).click(); await page.getByRole('button', { name: 'Play mission' }).click();
  await page.getByRole('button', { name: 'Start teaching practice' }).click(); await page.locator('.modeled-pod').click();
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'burst'); await page.getByRole('button', { name: 'Finish now', exact: true }).click();
  await expect(page.getByText(/Unlocked: Ice Ring!/)).toBeVisible();
  expect((await inventory(page))).toMatchObject({ lifetimeStars: 15, salvage: 12 });
  await page.getByRole('button', { name: /Done .*Back to hangar/ }).click(); await openBuilder(page); await choose(page, 'Ice Ring'); await choose(page, 'Swept wings');
  await page.reload(); await openBuilder(page); await expect(page.getByRole('button', { name: /^Ice Ring,/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('builder-preview').locator('img')).toHaveAttribute('src', /scout-swept-sunrise-none-twin/);
});

test('Salvage uses real shots, persists without restarting the scene, and never grants learning credit', async ({ page }) => {
  test.setTimeout(45000); await seedPilot(page, 0); await page.getByRole('button', { name: 'Play Salvage Run', exact: true }).click();
  const surface = page.getByTestId('flight-area'); await expect(surface).toHaveAttribute('data-ready', 'true');
  expect(await page.evaluate(() => navigator.locks.request('wordship-play', { ifAvailable: true }, lock => Boolean(lock)))).toBe(false);
  await surface.evaluate(element => element.setAttribute('data-instance-check', 'original')); await surface.click({ position: { x: 100, y: 100 } });
  await expect.poll(async () => (await inventory(page)).salvage, { timeout: 20000 }).toBeGreaterThanOrEqual(1);
  await expect(surface).toHaveAttribute('data-instance-check', 'original'); await expect(surface).toHaveAttribute('data-paused', 'false');
  await page.getByRole('button', { name: 'Pause flight', exact: true }).click(); const time = await surface.getAttribute('data-active-ms');
  await page.waitForTimeout(250); expect(await surface.getAttribute('data-active-ms')).toBe(time);
  await page.getByRole('button', { name: 'Finish salvage run', exact: true }).click();
  await expect.poll(() => page.evaluate(() => navigator.locks.request('wordship-play', { ifAvailable: true }, lock => Boolean(lock)))).toBe(true);
  const count = (await inventory(page)).salvage; await page.reload(); expect((await inventory(page))).toMatchObject({ lifetimeStars: 0, salvage: count });
  const records = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    const read = (store: string) => new Promise<any[]>(resolve => { const request = db.transaction(store).objectStore(store).getAll(); request.onsuccess = () => resolve(request.result); });
    const [events, grants, logs] = await Promise.all(['events', 'grants', 'playLogs'].map(read)); db.close(); return { events, grants, logs };
  });
  expect(records.events).toEqual([]); expect(records.grants).toEqual([]); expect(records.logs.some(log => log.salvageDurationMs > 0 && log.missionDurationMs === 0)).toBe(true);
});

test('builder keeps a failed selection visible and retries its save', async ({ page }) => {
  await seedPilot(page, 40, 30); await openBuilder(page);
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put; let fail = true;
    IDBObjectStore.prototype.put = function (value: any, key?: IDBValidKey) {
      if (this.name === 'inventory' && fail) { fail = false; throw new Error('Simulated storage failure'); }
      return put.call(this, value, key!);
    };
  });
  await page.getByRole('button', { name: /^Comet,/ }).click(); await expect(page.getByRole('button', { name: 'Retry save', exact: true })).toBeVisible();
  await expect(page.getByTestId('builder-preview').locator('img')).toHaveAttribute('src', /comet-/); expect((await inventory(page)).loadout).toBeUndefined();
  await page.getByRole('button', { name: 'Retry save', exact: true }).click(); await expect.poll(async () => (await inventory(page)).loadout?.hull).toBe('comet');
});

test('failed Salvage writes pause the run and retry the same award without losing or doubling it', async ({ page }) => {
  test.setTimeout(45000); await seedPilot(page, 0); await page.getByRole('button', { name: 'Play Salvage Run', exact: true }).click();
  const surface = page.getByTestId('flight-area'); await expect(surface).toHaveAttribute('data-ready', 'true');
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put; let fail = true;
    IDBObjectStore.prototype.put = function (value: any, key?: IDBValidKey) {
      if (this.name === 'inventory' && fail) { fail = false; throw new Error('Simulated Salvage write failure'); }
      return put.call(this, value, key!);
    };
  });
  await surface.click({ position: { x: 100, y: 100 } });
  await expect(page.getByRole('button', { name: 'Retry Salvage saving', exact: true })).toBeVisible({ timeout: 20000 });
  await expect(surface).toHaveAttribute('data-paused', 'true'); await expect(page.getByRole('button', { name: 'Finish salvage run', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Retry Salvage saving', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Retry Salvage saving', exact: true })).toHaveCount(0);
  await expect.poll(async () => (await inventory(page)).salvage).toBeGreaterThanOrEqual(1);
  await page.getByRole('button', { name: 'Finish salvage run', exact: true }).click();
  const ledger = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    const awards = await new Promise<any[]>(resolve => { const request = db.transaction('salvageAwards').objectStore('salvageAwards').getAll(); request.onsuccess = () => resolve(request.result); }); db.close(); return awards;
  });
  expect(new Set(ledger.map(award => award.id)).size).toBe(ledger.length); expect((await inventory(page)).salvage).toBe(ledger.length);
});
