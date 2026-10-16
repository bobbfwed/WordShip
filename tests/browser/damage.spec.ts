import { expect, test } from '@playwright/test';

for (const preference of ['enabled', 'disabled', 'system-reduced'] as const) {
  test(`enemy damage is clear and shake respects ${preference}`, async ({ page }) => {
    await page.clock.install();
    if (preference === 'system-reduced') await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => Object.defineProperty(speechSynthesis, 'getVoices', { value: () => [] }));
    await page.goto('/');
    await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
    await page.evaluate(async preference => {
      const db = await new Promise<IDBDatabase>(resolve => {
        const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result);
      });
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(['profiles', 'inventory'], 'readwrite');
        const profile = tx.objectStore('profiles').get('local-player');
        profile.onsuccess = () => tx.objectStore('profiles').put({ ...profile.result, subjectMode: 'math', precision: true,
          reducedEffects: false, screenShake: preference !== 'disabled', narrationVolume: 0,
          missionComposition: [{ subject: 'math', questions: 2 }],
          subjects: { enabled: { words: false, phonics: false, math: true, spelling: false }, weights: { words: 0, phonics: 0, math: 1, spelling: 0 }, mathMax: 10, addition: true, subtraction: true, mathVisuals: false },
          pageSpeech: { hangar: false, parent: false, preflight: false, mission: false, results: false } });
        tx.objectStore('inventory').put({ profileId: 'local-player', lifetimeStars: 99000, salvage: 99000,
          progressionVersion: 5, ownedParts: [], ownedCosmetics: [], loadout: { map: 'map.magma-station', weapon: 'weapon.comet-lance' } });
        tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
      });
      db.close();
    }, preference);
    await page.reload();
    await page.getByRole('button', { name: 'Play mission' }).click();
    await page.getByRole('button', { name: 'Start math mission', exact: true }).click();
    const mission = page.getByTestId('word-mission'), surface = page.getByTestId('mission-flight');
    await expect(mission).toHaveAttribute('data-phase', 'choice');
    const equation = await page.locator('.mission-banner strong').innerText();
    const [a, b] = equation.match(/\d+/g)!.map(Number), answer = equation.includes('+') ? a + b : a - b;
    await page.getByTestId('answer-pod').filter({ hasNotText: new RegExp(`^${answer}$`) }).first().click({ force: true });
    await expect(page.getByLabel('2 shields', { exact: true })).toBeVisible();
    await expect(mission).toHaveAttribute('data-combat-damage-count', '0');
    await expect(page.locator('.damage-notice')).toHaveCount(0);
    await expect(surface).toHaveAttribute('data-screen-shake-enabled', String(preference === 'enabled'));
    await page.evaluate(() => {
      const surface = document.querySelector<HTMLElement>('[data-testid="mission-flight"]')!;
      const record = { shook: false, notice: false, shields: false };
      (window as unknown as { damageObservation: typeof record }).damageObservation = record;
      new MutationObserver(() => {
        if (surface.dataset.cameraShaking === 'true') record.shook = true;
        if (document.querySelector('.damage-notice')?.textContent === 'Enemy hit · Shield lost') record.notice = true;
        if (document.querySelector('.shields-damaged')) record.shields = true;
      }).observe(document.querySelector('[data-testid="word-mission"]')!, { attributes: true, childList: true, subtree: true });
    });
    await page.getByTestId('answer-pod').filter({ hasText: new RegExp(`^${answer}$`) }).click({ force: true });
    await expect(mission).toHaveAttribute('data-phase', 'burst');
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
    const box = (await surface.locator('canvas').boundingBox())!;
    const shipX = Number(await surface.getAttribute('data-ship-x')), shipY = Number(await surface.getAttribute('data-ship-y'));
    // Use normal relative-drag input to park beside the first moving gate.
    // A keyboard flight from an early answer pod can miss its short combat window.
    const startX = box.x + 650 / 720 * box.width, startY = box.y + 600 / 1280 * box.height;
    await page.mouse.move(startX, startY); await page.mouse.down();
    await page.mouse.move(startX + (48 - shipX) / 720 * box.width, startY + (800 - shipY) / 1280 * box.height, { steps: 2 });
    await page.mouse.up();
    await page.clock.runFor(1800);
    await expect.poll(async () => Number(await mission.getAttribute('data-combat-damage-count')), { intervals: [20], timeout: 6000 }).toBeGreaterThan(0);
    await expect.poll(() => page.evaluate(() => (window as unknown as { damageObservation: { notice: boolean; shields: boolean } }).damageObservation))
      .toMatchObject({ notice: true, shields: true });
    await expect.poll(() => page.evaluate(() => (window as unknown as { damageObservation: { shook: boolean } }).damageObservation.shook))
      .toBe(preference === 'enabled');
    await page.clock.runFor(3000);
    await expect(mission).toHaveAttribute('data-phase', 'choice', { timeout: 6000 });
    await expect(surface).toHaveAttribute('data-camera-shaking', 'false');
    await expect(page.locator('.damage-notice')).toHaveCount(0);
    await expect(page.getByLabel('1 Adventure Stars this mission', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Finish now', exact: true }).click();
  });
}
