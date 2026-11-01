import { openParentSection } from './parent.helpers';
import { expect, test, type Page } from '@playwright/test';
async function seed(page: Page, mode: string = 'math', mathVisuals = false) {
  await page.addInitScript(() => Object.defineProperty(speechSynthesis, 'getVoices', { value: () => [] }));
  await page.goto('/'); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await page.evaluate(async ({ mode, mathVisuals }) => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    await new Promise<void>((resolve, reject) => { const tx = db.transaction('profiles', 'readwrite'), request = tx.objectStore('profiles').get('local-player');
      request.onsuccess = () => tx.objectStore('profiles').put({ ...request.result, subjectMode: mode, precision: true, narrationVolume: 0,
        subjects: { enabled: { words: true, phonics: true, math: true }, weights: { words: .6, phonics: .2, math: .2 }, mathMax: 10, addition: true, subtraction: true, mathVisuals },
        pageSpeech: { hangar: false, parent: false, preflight: false, mission: false, results: false } }); tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
    }); db.close();
  }, { mode, mathVisuals }); await page.reload(); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
}
async function openParent(page: Page) {
  const hold = page.getByRole('button', { name: 'Parent area · hold 3 seconds' }); await hold.focus(); await page.keyboard.down('Space');
  await expect(page.getByRole('heading', { name: 'Words for the next adventure.' })).toBeVisible({ timeout: 4500 }); await page.keyboard.up('Space');
  await openParentSection(page, 'missions');
}
async function save(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    const read = (store: string) => new Promise<any[]>(resolve => { const request = db.transaction(store).objectStore(store).getAll(); request.onsuccess = () => resolve(request.result); });
    const [events, grants, sessions, profiles] = await Promise.all(['events', 'grants', 'sessions', 'profiles'].map(read)); db.close(); return { events, grants, sessions, profile: profiles[0] };
  });
}
function answer(equation: string) { const [a, b] = equation.match(/\d+/g)!.map(Number); return equation.includes('+') ? a + b : a - b; }
for (const operation of ['addition', 'subtraction'] as const) test(`${operation} counting shapes show the operands, four choices fit, and earned stars fly to the counter`, async ({ page }, testInfo) => {
  await seed(page, 'math', true); await openParent(page);
  await page.getByRole('checkbox', { name: `Enable ${operation === 'addition' ? 'subtraction' : 'addition'}`, exact: true }).uncheck();
  await page.getByRole('button', { name: 'Save parent settings' }).click(); await expect(page.getByText('Parent settings saved.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Back to hangar', exact: true }).click(); await page.getByRole('button', { name: 'Play mission' }).click(); await page.getByRole('button', { name: 'Start math mission' }).click();
  const mission = page.getByTestId('word-mission'); await expect(mission).toHaveAttribute('data-phase', 'choice');
  const equation = await page.locator('.mission-banner strong').innerText(), [a, b] = equation.match(/\d+/g)!.map(Number), correct = answer(equation);
  await expect(page.locator('.math-counters')).toBeVisible(); await expect(page.getByTestId('answer-pod')).toHaveCount(4);
  await expect(page.locator('.count-shape.circle')).toHaveCount(operation === 'addition' ? a : correct);
  await expect(page.locator('.count-shape.diamond')).toHaveCount(operation === 'addition' ? b : 0);
  await expect(page.locator('.count-shape.removed')).toHaveCount(operation === 'subtraction' ? b : 0);
  const boxes = await page.getByTestId('answer-pod').evaluateAll(elements => elements.map(element => { const r = element.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; }));
  for (let i = 0; i < boxes.length; i++) for (const box of boxes.slice(i + 1)) expect(box.left >= boxes[i].right || box.right <= boxes[i].left || box.top >= boxes[i].bottom || box.bottom <= boxes[i].top).toBe(true);
  const counter = await page.locator('.math-counters').boundingBox(); expect(boxes.every(box => box.top > counter!.y + counter!.height)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath(`${operation}-counting.png`) });
  await page.getByTestId('answer-pod').filter({ hasText: new RegExp(`^${correct}$`) }).click({ force: true });
  await expect(page.getByTestId('collected-star')).toBeVisible(); await expect(page.getByLabel('1 Adventure Stars this mission')).toBeVisible();
  await expect(mission).toHaveAttribute('data-phase', 'burst'); await expect(page.getByTestId('mission-flight')).toHaveAttribute('data-enemy-spawn-max-y', '-100');
  await page.getByRole('button', { name: 'Finish now', exact: true }).click();
  expect((await save(page)).events[0]).toMatchObject({ outcome: 'assisted_correct', firstChoice: false, priorHelp: true });
});
test('parent rearranges a question composition, reloads it, and the final battle follows exactly two questions', async ({ page }) => {
  test.setTimeout(60000);
  await seed(page, 'mixed'); await openParent(page);
  await page.getByLabel('Block 2 subject').selectOption('math'); await page.getByLabel('Block 2 questions').fill('1');
  await page.getByRole('button', { name: 'Remove block 3', exact: true }).click(); await page.getByRole('button', { name: 'Add question block' }).click();
  await page.getByLabel('Block 3 subject').selectOption('math'); await page.getByRole('button', { name: 'Move block 2 earlier', exact: true }).click();
  await page.getByRole('button', { name: 'Save parent settings' }).click(); await expect(page.getByText('Parent settings saved.', { exact: true })).toBeVisible();
  await page.reload(); await page.getByRole('button', { name: 'Play mission' }).click(); await page.getByRole('button', { name: 'Continue with Math only' }).click();
  await expect(page.locator('.mission-summary > span:nth-child(1) strong')).toHaveText('2 questions');
  await expect(page.locator('.mission-summary > span:nth-child(2) strong')).toContainText('minutes, at your pace');
  await page.getByRole('button', { name: 'Start math mission' }).click();
  for (let i = 0; i < 2; i++) {
    await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'choice');
    const correct = answer(await page.locator('.mission-banner strong').innerText());
    await page.getByTestId('answer-pod').filter({ hasText: new RegExp(`^${correct}$`) }).click({ force: true });
    await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'burst', { timeout: 15000 });
  }
  await expect(page.getByTestId('mission-flight')).toHaveAttribute('data-final-battle', 'waves');
  await page.getByRole('button', { name: 'Finish now', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Nice collecting!' })).toBeVisible();
  const saved = await save(page); expect(saved.grants).toHaveLength(2); expect(saved.events).toHaveLength(2);
  expect(saved.sessions[0]).toMatchObject({ plannedQuestionCount: 2, completedPromptCount: 2, endReason: 'finished_early', plannedComposition: [{ subject: 'math', questions: 1 }, { subject: 'math', questions: 1 }] });
});
test('silent math keeps answer private; wrong then Help shows accurate dots and keeps separate evidence', async ({ page }, testInfo) => {
  await seed(page); await page.getByRole('button', { name: 'Play mission' }).click(); await page.getByRole('button', { name: 'Start math mission' }).click();
  const mission = page.getByTestId('word-mission'); await expect(mission).toHaveAttribute('data-subject', 'math'); await expect(mission).toHaveAttribute('data-phase', 'choice');
  const equation = await page.locator('.mission-banner strong').innerText(), correct = answer(equation);
  expect(equation.endsWith('= ?')).toBe(true); await expect(page.locator('.math-support')).toHaveCount(0); await expect(page.locator('.modeled-pod')).toHaveCount(0);
  const wrong = page.getByTestId('answer-pod').filter({ hasNotText: new RegExp(`^${correct}$`) }).first(); await wrong.click({ force: true });
  await expect(page.getByLabel('2 shields', { exact: true })).toBeVisible();
  await expect(mission).toHaveAttribute('data-phase', 'choice'); await page.getByRole('button', { name: 'Help', exact: true }).click(); await expect(mission).toHaveAttribute('data-phase', 'assist');
  await expect(page.locator('.ten-frame .filled')).toHaveCount(correct); await expect(page.locator('.math-support')).toContainText(`= ${correct}`);
  const time = await page.locator('.mission-time').textContent(); await page.waitForTimeout(1100); await expect(page.locator('.mission-time')).toHaveText(time!);
  await page.screenshot({ path: testInfo.outputPath('math-help.png') });
  await page.locator('.modeled-pod').click({ force: true }); await expect(mission).toHaveAttribute('data-phase', 'burst');
  await expect(mission).toHaveAttribute('data-phase', 'choice', { timeout: 6000 });
  const next = answer(await page.locator('.mission-banner strong').innerText()); await page.getByTestId('answer-pod').filter({ hasText: new RegExp(`^${next}$`) }).click({ force: true });
  await expect(mission).toHaveAttribute('data-phase', 'feedback'); await page.getByRole('button', { name: 'Finish now', exact: true }).click(); await expect(page.getByRole('heading', { name: 'Nice collecting!' })).toBeVisible();
  const saved = await save(page); expect(saved.events.map(event => event.outcome)).toEqual(expect.arrayContaining(['independent_incorrect', 'assisted_correct', 'independent_correct']));
  expect(saved.events.every(event => event.subject === 'math')).toBe(true); expect(saved.grants).toHaveLength(2); expect(saved.events.find(event => event.outcome === 'assisted_correct')).toMatchObject({ firstChoice: false, priorHelp: true });
  await page.getByRole('button', { name: 'Done · Back to hangar' }).click(); await openParent(page); await openParentSection(page, 'profiles');
  await expect(page.getByRole('heading', { name: 'Practice by subject' })).toBeVisible();
});
test('missing sounds require an explicit available-subject choice; all disabled stays disabled after reload', async ({ page }) => {
  await seed(page, 'mixed'); await page.getByRole('button', { name: 'Play mission' }).click();
  await expect(page.getByRole('button', { name: 'Start mixed mission' })).toBeDisabled();
  await expect(page.getByRole('alert')).toContainText('Parent review needed.');
  await expect(page.getByRole('alert')).toContainText(/Sounds needs a parent to .*approve/);
  await page.getByRole('button', { name: 'Continue with Math only' }).click(); await expect(page.getByRole('button', { name: 'Start math mission' })).toBeEnabled();
  await openParent(page); for (const name of ['Words', 'Sounds', 'Math']) await page.getByRole('checkbox', { name: `Enable ${name}`, exact: true }).uncheck();
  await page.getByRole('button', { name: 'Save parent settings' }).click(); await expect(page.getByText('Parent settings saved.', { exact: true })).toBeVisible();
  await page.reload(); await page.getByRole('button', { name: 'Play mission' }).click(); await expect(page.getByText('Choose a subject, or ask a parent to set up questions.', { exact: true })).toBeVisible();
  for (const name of ['Words', 'Sounds', 'Math']) await expect(page.getByRole('button', { name, exact: true })).toBeDisabled();
  expect((await save(page)).profile.subjects.enabled).toEqual({ words: false, phonics: false, math: false, spelling: false });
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
  await seed(page, 'phonics'); await openParent(page); await openParentSection(page, 'controls');
  await page.getByLabel('Narration volume', { exact: true }).press('End');
  await page.getByRole('button', { name: 'Save parent settings' }).click(); await expect(page.getByText('Parent settings saved.', { exact: true })).toBeVisible();
  await openParentSection(page, 'sounds');
  const sound = page.locator('.word-row').filter({ has: page.locator('summary > strong', { hasText: /^\/m\/$/ }) }); await sound.locator('summary').first().click();
  await sound.getByLabel('Upload m sound', { exact: true }).setInputFiles('public/assets/audio/words/class.wav'); await expect(sound.getByText('Recording saved. Preview before approving.', { exact: true })).toBeVisible();
  const approve = sound.getByRole('button', { name: 'Approve m sound + letters', exact: true }); await expect(approve).toBeDisabled();
  await sound.getByRole('button', { name: 'Preview m sound', exact: true }).click(); await expect(approve).toBeEnabled({ timeout: 7000 }); await approve.click(); await expect(sound.getByText('Sound and mapping approved and enabled.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Back to hangar', exact: true }).click(); await page.getByRole('button', { name: 'Play mission' }).click(); await page.getByRole('button', { name: 'Start sound mission' }).click();
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-subject', 'phonics'); await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'assist', { timeout: 10000 });
  await expect(page.locator('.modeled-pod')).toHaveText('m'); await page.locator('.modeled-pod').click({ force: true }); await expect(page.getByLabel('1 Adventure Stars this mission')).toBeVisible();
  await page.getByRole('button', { name: 'Finish now', exact: true }).click(); await expect(page.getByRole('heading', { name: 'Nice collecting!' })).toBeVisible();
  expect((await save(page)).events[0]).toMatchObject({ subject: 'phonics', outcome: 'modeled_completion', firstChoice: false, priorHelp: true });
});
