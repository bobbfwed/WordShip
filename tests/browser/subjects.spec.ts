import { expect, test, type Page } from '@playwright/test';
async function seed(page: Page, mode: string = 'math') {
  await page.addInitScript(() => Object.defineProperty(speechSynthesis, 'getVoices', { value: () => [] }));
  await page.goto('/'); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await page.evaluate(async mode => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    await new Promise<void>((resolve, reject) => { const tx = db.transaction('profiles', 'readwrite'), request = tx.objectStore('profiles').get('local-player');
      request.onsuccess = () => tx.objectStore('profiles').put({ ...request.result, subjectMode: mode, precision: true, narrationVolume: 0,
        pageSpeech: { hangar: false, parent: false, preflight: false, mission: false, results: false } }); tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
    }); db.close();
  }, mode); await page.reload(); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
}
async function openParent(page: Page) {
  const hold = page.getByRole('button', { name: 'Parent area · hold 3 seconds' }); await hold.focus(); await page.keyboard.down('Space');
  await expect(page.getByRole('heading', { name: 'Words for the next adventure.' })).toBeVisible({ timeout: 4500 }); await page.keyboard.up('Space');
}
async function save(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    const read = (store: string) => new Promise<any[]>(resolve => { const request = db.transaction(store).objectStore(store).getAll(); request.onsuccess = () => resolve(request.result); });
    const [events, grants, sessions, profiles] = await Promise.all(['events', 'grants', 'sessions', 'profiles'].map(read)); db.close(); return { events, grants, sessions, profile: profiles[0] };
  });
}
function answer(equation: string) { const [a, b] = equation.match(/\d+/g)!.map(Number); return equation.includes('+') ? a + b : a - b; }
test('silent math keeps answer private; wrong then Help shows accurate dots and keeps separate evidence', async ({ page }, testInfo) => {
  await seed(page); await page.getByRole('button', { name: 'Play mission' }).click(); await page.getByRole('button', { name: 'Start math mission' }).click();
  const mission = page.getByTestId('word-mission'); await expect(mission).toHaveAttribute('data-subject', 'math'); await expect(mission).toHaveAttribute('data-phase', 'choice');
  const equation = await page.locator('.mission-banner strong').innerText(), correct = answer(equation);
  expect(equation.endsWith('= ?')).toBe(true); await expect(page.locator('.math-support')).toHaveCount(0); await expect(page.locator('.modeled-pod')).toHaveCount(0);
  const wrong = page.getByTestId('answer-pod').filter({ hasNotText: new RegExp(`^${correct}$`) }); await wrong.click({ force: true });
  await expect(page.getByLabel('2 shields', { exact: true })).toBeVisible();
  await expect(mission).toHaveAttribute('data-phase', 'choice'); await page.getByRole('button', { name: 'Help', exact: true }).click(); await expect(mission).toHaveAttribute('data-phase', 'assist');
  await expect(page.locator('.ten-frame .filled')).toHaveCount(correct); await expect(page.locator('.math-support')).toContainText(`= ${correct}`);
  const time = await page.getByLabel('Mission time remaining').textContent(); await page.waitForTimeout(1100); await expect(page.getByLabel('Mission time remaining')).toHaveText(time!);
  await page.screenshot({ path: testInfo.outputPath('math-help.png') });
  await page.locator('.modeled-pod').click({ force: true }); await expect(mission).toHaveAttribute('data-phase', 'burst');
  await expect(mission).toHaveAttribute('data-phase', 'choice', { timeout: 6000 });
  const next = answer(await page.locator('.mission-banner strong').innerText()); await page.getByTestId('answer-pod').filter({ hasText: new RegExp(`^${next}$`) }).click({ force: true });
  await expect(mission).toHaveAttribute('data-phase', 'feedback'); await page.getByRole('button', { name: 'Finish now', exact: true }).click(); await expect(page.getByRole('heading', { name: 'Nice collecting!' })).toBeVisible();
  const saved = await save(page); expect(saved.events.map(event => event.outcome)).toEqual(expect.arrayContaining(['independent_incorrect', 'assisted_correct', 'independent_correct']));
  expect(saved.events.every(event => event.subject === 'math')).toBe(true); expect(saved.grants).toHaveLength(2); expect(saved.events.find(event => event.outcome === 'assisted_correct')).toMatchObject({ firstChoice: false, priorHelp: true });
  await page.getByRole('button', { name: 'Done · Back to hangar' }).click(); await openParent(page); await expect(page.getByRole('heading', { name: 'Practice by subject' })).toBeVisible();
});
test('missing sounds require an explicit available-subject choice; all disabled stays disabled after reload', async ({ page }) => {
  await seed(page, 'mixed'); await page.getByRole('button', { name: 'Play mission' }).click();
  await expect(page.getByRole('button', { name: 'Start mixed mission' })).toBeDisabled(); await expect(page.getByText('No sound pack is supplied.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Continue with Math only' }).click(); await expect(page.getByRole('button', { name: 'Start math mission' })).toBeEnabled();
  await openParent(page); for (const name of ['Words', 'Sounds', 'Math']) await page.getByRole('checkbox', { name: `Enable ${name}`, exact: true }).uncheck();
  await page.getByRole('button', { name: 'Save parent settings' }).click(); await expect(page.getByText('Parent settings saved.', { exact: true })).toBeVisible();
  await page.reload(); await page.getByRole('button', { name: 'Play mission' }).click(); await expect(page.getByText('Enable at least one subject with a positive practice weight', { exact: false })).toBeVisible();
  for (const name of ['Words', 'Sounds', 'Math']) await expect(page.getByRole('button', { name, exact: true })).toBeDisabled();
  expect((await save(page)).profile.subjects.enabled).toEqual({ words: false, phonics: false, math: false });
});
test('parent math range and operations persist and missing operations prevent launch', async ({ page }) => {
  await seed(page); await openParent(page); await page.getByLabel('Math range', { exact: true }).selectOption('5'); await page.getByRole('checkbox', { name: 'Enable addition', exact: true }).uncheck();
  await page.getByRole('button', { name: 'Save parent settings' }).click(); await expect(page.getByText('Parent settings saved.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Back to hangar', exact: true }).click(); await page.getByRole('button', { name: 'Play mission' }).click(); await page.getByRole('button', { name: 'Start math mission' }).click();
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'choice'); const equation = await page.locator('.mission-banner strong').innerText(); expect(equation.includes('−')).toBe(true); expect(equation.match(/\d+/g)!.map(Number).every(number => number <= 5)).toBe(true);
  await page.getByRole('button', { name: 'Finish now', exact: true }).click(); await page.getByRole('button', { name: 'Done · Back to hangar' }).click(); await openParent(page);
  await page.getByRole('checkbox', { name: 'Enable subtraction', exact: true }).uncheck(); await page.getByRole('button', { name: 'Save parent settings' }).click(); await expect(page.getByText('Parent settings saved.', { exact: true })).toBeVisible();
  await page.reload(); await page.getByRole('button', { name: 'Play mission' }).click(); await expect(page.getByRole('button', { name: 'Start math mission' })).toBeDisabled();
});
test('sound upload requires preview approval and plays a recording without a device voice', { tag: '@audio' }, async ({ page }) => {
  // This whole-word WAV is only a transport/playback fixture, never a verified phoneme asset.
  await seed(page, 'phonics'); await openParent(page); await page.getByLabel('Narration volume', { exact: true }).press('End');
  await page.getByRole('button', { name: 'Save parent settings' }).click(); await expect(page.getByText('Parent settings saved.', { exact: true })).toBeVisible();
  const sound = page.locator('.word-row').filter({ has: page.locator('summary > strong', { hasText: /^\/m\/$/ }) }); await sound.locator('summary').first().click();
  await sound.getByLabel('Upload m sound', { exact: true }).setInputFiles('public/assets/audio/words/class.wav'); await expect(sound.getByText('Recording saved. Preview before approving.', { exact: true })).toBeVisible();
  const approve = sound.getByRole('button', { name: 'Approve m sound + letters', exact: true }); await expect(approve).toBeDisabled();
  await sound.getByRole('button', { name: 'Preview m sound', exact: true }).click(); await expect(approve).toBeEnabled({ timeout: 7000 }); await approve.click(); await expect(sound.getByText('Sound and mapping approved and enabled.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Back to hangar', exact: true }).click(); await page.getByRole('button', { name: 'Play mission' }).click(); await page.getByRole('button', { name: 'Start sound mission' }).click();
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-subject', 'phonics'); await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'assist', { timeout: 10000 });
  await expect(page.locator('.modeled-pod')).toHaveText('m'); await page.locator('.modeled-pod').click({ force: true }); await expect(page.getByLabel('1 Build Stars this mission')).toBeVisible();
  await page.getByRole('button', { name: 'Finish now', exact: true }).click(); await expect(page.getByRole('heading', { name: 'Nice collecting!' })).toBeVisible();
  expect((await save(page)).events[0]).toMatchObject({ subject: 'phonics', outcome: 'modeled_completion', firstChoice: false, priorHelp: true });
});
