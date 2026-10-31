import { expect, test, type Page } from '@playwright/test';

async function start(page: Page) {
  await page.addInitScript(() => Object.defineProperty(speechSynthesis, 'getVoices', { value: () => [] }));
  await page.goto('/'); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('profiles', 'readwrite'), store = tx.objectStore('profiles'), request = store.get('local-player');
      request.onsuccess = () => store.put({ ...request.result, subjectMode: 'math', precision: true, narrationVolume: 0, effectsVolume: 0, musicVolume: 0,
        subjects: { enabled: { words: false, phonics: false, math: true, spelling: false }, weights: { words: 0, phonics: 0, math: 1, spelling: 0 }, mathMax: 10, addition: true, subtraction: true, mathVisuals: false },
        missionComposition: [{ subject: 'math', questions: 1 }], pageSpeech: { hangar: false, preflight: false, mission: false, results: false } });
      tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
    }); db.close();
  });
  await page.reload(); await page.getByRole('button', { name: 'Play mission', exact: true }).click();
  await page.getByRole('button', { name: 'Start math mission', exact: true }).click();
  const mission = page.getByTestId('word-mission'); await expect(mission).toHaveAttribute('data-phase', 'choice');
  const equation = await page.locator('.mission-banner strong').innerText(), [a, b] = equation.match(/\d+/g)!.map(Number), answer = equation.includes('+') ? a + b : a - b;
  await page.getByTestId('answer-pod').filter({ hasText: new RegExp(`^${answer}$`) }).click();
  await expect(mission).toHaveAttribute('data-phase', 'burst');
  return page.getByTestId('mission-flight');
}

test('the final battle renews enemies, requires a real boss kill and collects gold before landing', async ({ page }, testInfo) => {
  test.setTimeout(150000);
  const flight = await start(page);
  await flight.focus();
  await expect(flight).toHaveAttribute('data-final-battle', 'boss', { timeout: 55000 });
  await expect(page.getByLabel(/Boss shield/)).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('final-boss.png') });
  let steering: string | null = null;
  for (let i = 0; i < 100 && await flight.getAttribute('data-final-battle') === 'boss'; i++) {
    const ship = Number(await flight.getAttribute('data-ship-x')), boss = Number(await flight.getAttribute('data-boss-x'));
    const next = Math.abs(ship - boss) < 35 ? null : ship < boss ? 'ArrowRight' : 'ArrowLeft';
    if (steering !== next) { if (steering) await page.keyboard.up(steering); if (next) await page.keyboard.down(next); steering = next; }
    await page.waitForTimeout(350);
  }
  if (steering) await page.keyboard.up(steering);
  await expect(flight).toHaveAttribute('data-final-battle', 'collect');
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'burst');
  await page.waitForTimeout(5000);
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'burst');
  await expect(page.getByRole('heading', { name: 'Nice collecting!', exact: true })).toBeVisible({ timeout: 10000 });
  const progress = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    const read = (store: string) => new Promise<any[]>(resolve => { const request = db.transaction(store).objectStore(store).getAll(); request.onsuccess = () => resolve(request.result); });
    const [inventory, awards, grants] = await Promise.all(['inventory', 'salvageAwards', 'grants'].map(read)); db.close();
    return { salvage: inventory[0].salvage, awards: awards.map(item => item.id), stars: inventory[0].lifetimeStars, grants: grants.length };
  });
  expect(progress.salvage).toBeGreaterThanOrEqual(8);
  expect(progress.awards.length).toBe(new Set(progress.awards).size);
  expect(progress.stars).toBe(1); expect(progress.grants).toBe(1);
});
