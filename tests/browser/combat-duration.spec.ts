import { expect, test } from '@playwright/test';

for (const [completedMissions, previousDuration] of [[0, 3000], [5, 8000]] as const) {
  test(`post-answer combat gains a full second at session tier ${completedMissions}`, async ({ page }) => {
    test.setTimeout(60000);
    await page.clock.install();
    await page.addInitScript(() => Object.defineProperty(speechSynthesis, 'getVoices', { value: () => [] }));
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Play mission' })).toBeEnabled();
    await page.evaluate(async count => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
      });
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('profiles', 'readwrite'), store = tx.objectStore('profiles'), request = store.get('local-player');
        request.onsuccess = () => store.put({ ...request.result, subjectMode: 'math', precision: true, narrationVolume: 0,
          missionComposition: [{ subject: 'math', questions: 1 }],
          pageSpeech: { hangar: false, preflight: false, mission: false, results: false },
          subjects: { enabled: { words: false, phonics: false, math: true, spelling: false }, weights: { words: 0, phonics: 0, math: 1, spelling: 0 }, mathMax: 10, addition: true, subtraction: true, mathVisuals: false } });
        tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
      });
      db.close();
      sessionStorage.setItem('wordship-play-session', JSON.stringify({ id: 'combat-duration-fixture', missions: count, played: count,
        completed: Array.from({ length: count }, (_, index) => `completed-${index}`) }));
    }, completedMissions);
    await page.reload();
    await page.getByRole('button', { name: 'Play mission' }).click();
    await page.getByRole('button', { name: 'Start math mission', exact: true }).click();
    const mission = page.getByTestId('word-mission');
    await expect(mission).toHaveAttribute('data-phase', 'choice');
    const equation = await page.locator('.mission-banner strong').innerText();
    const [a, b] = equation.match(/\d+/g)!.map(Number), answer = equation.includes('+') ? a + b : a - b;
    // Freeze before answer capture. A 50ms future deadline after entering combat
    // races the browser/runner round trip on a busy machine.
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 2000));
    await page.getByTestId('answer-pod').filter({ hasText: new RegExp(`^${answer}$`) }).click({ force: true });
    // Precision capture still moves the ship and waits for its dwell. Advance
    // in small steps, stopping at the actual burst boundary.
    for (let tick = 0; tick < 150 && await mission.getAttribute('data-phase') !== 'burst'; tick++) {
      await page.clock.runFor(100);
    }
    await expect(mission).toHaveAttribute('data-phase', 'burst');
    await page.clock.fastForward(previousDuration + 200);
    await expect(mission).toHaveAttribute('data-phase', 'burst');
    await page.getByRole('button', { name: 'Pause', exact: true }).click();
    await page.clock.fastForward(10000);
    await expect(mission).toHaveAttribute('data-phase', 'burst');
    await page.getByRole('button', { name: 'Resume', exact: true }).click();
    await page.clock.fastForward(1000);
    await expect(page.getByRole('heading', { name: /Nice collecting/ })).toBeVisible();
    await expect(page.locator('.earned-stars')).toContainText('1 Adventure Stars');
  });
}
