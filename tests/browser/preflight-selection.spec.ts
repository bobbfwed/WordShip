import { expect, test, type Page } from '@playwright/test';

async function seedMixed(page: Page, composition = [
  { subject: 'math', questions: 1 },
  { subject: 'phonics', questions: 2 },
  { subject: 'math', questions: 1 },
]) {
  await page.addInitScript(() => Object.defineProperty(speechSynthesis, 'getVoices', { value: () => [] }));
  await page.goto('/');
  await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await page.evaluate(async composition => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('profiles', 'readwrite');
      const request = tx.objectStore('profiles').get('local-player');
      request.onsuccess = () => tx.objectStore('profiles').put({ ...request.result, subjectMode: 'mixed', missionComposition: composition,
        narrationVolume: 1, subjects: { enabled: { words: false, phonics: true, math: true, spelling: false },
          weights: { words: 1, phonics: 1, math: 1, spelling: 1 }, mathMax: 10, addition: true, subtraction: true } });
      tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, composition);
  await page.reload();
  await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Play mission' }).click();
}

async function readSessions(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    const rows = await new Promise<any[]>(resolve => { const request = db.transaction('sessions').objectStore('sessions').getAll(); request.onsuccess = () => resolve(request.result); });
    db.close(); return rows;
  });
}

async function expectQuestionCount(page: Page, count: number) {
  await expect(page.locator('.mission-summary > span:nth-child(1) strong')).toHaveText(`${count} questions`);
  await expect(page.locator('.mission-summary > span:nth-child(2) strong')).toContainText('minutes');
}
async function expectMissionOrder(page: Page, order: string) {
  await expect(page.locator('.mission-order .sr-only')).toHaveText(`Mission order: ${order}.`);
}

async function seedReadyWordsAndMath(page: Page) {
  await page.addInitScript(() => {
    const voice = { voiceURI: 'test-local', name: 'Test local voice', lang: 'en-US', localService: true, default: true };
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: class { constructor(public text: string) {} } });
    Object.defineProperty(speechSynthesis, 'getVoices', { value: () => [voice] });
    Object.defineProperty(speechSynthesis, 'cancel', { value: () => {} });
    Object.defineProperty(speechSynthesis, 'speak', { value: (utterance: SpeechSynthesisUtterance) => setTimeout(() => utterance.onend?.(new Event('end') as SpeechSynthesisEvent), 20) });
  });
  await page.goto('/'); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['profiles', 'words'], 'readwrite');
      const profile = tx.objectStore('profiles').get('local-player');
      profile.onsuccess = () => tx.objectStore('profiles').put({ ...profile.result, subjectMode: 'mixed', precision: true, voiceURI: 'test-local', cuesReviewed: true,
        pageSpeech: { hangar: false, preflight: false, mission: false, results: false },
        narrationVolume: 1, missionComposition: [{ subject: 'words', questions: 1 }, { subject: 'phonics', questions: 1 }, { subject: 'math', questions: 1 }],
        subjects: { enabled: { words: true, phonics: true, math: true, spelling: false }, weights: { words: 1, phonics: 1, math: 1, spelling: 1 }, mathMax: 10, addition: true, subtraction: true } });
      const words = tx.objectStore('words').getAll();
      words.onsuccess = () => words.result.forEach(word => tx.objectStore('words').put({ ...word, active: word.normalizedText === 'class',
        audioRef: null, audioStatus: 'approved_tts:test-local' }));
      tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
    }); db.close();
  });
  await page.reload(); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Play mission' }).click();
}

async function readMissionEvidence(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    const read = (store: string) => new Promise<any[]>(resolve => { const request = db.transaction(store).objectStore(store).getAll(); request.onsuccess = () => resolve(request.result); });
    const [events, grants, sessions] = await Promise.all(['events', 'grants', 'sessions'].map(read)); db.close(); return { events, grants, sessions };
  });
}

test('mixed checklist preserves parent block order and count, and available-only follows the current selection', async ({ page }) => {
  await seedMixed(page);
  const choices = page.getByRole('group', { name: 'Choose what to practice' });
  const sounds = choices.getByRole('checkbox', { name: 'Include Sounds' });
  const math = choices.getByRole('checkbox', { name: 'Include Math' });
  await expect(sounds).toBeChecked();
  await expect(math).toBeChecked();
  await expect(choices.getByRole('checkbox', { name: 'Include Spelling' })).toBeDisabled();
  await expectQuestionCount(page, 4);
  await expectMissionOrder(page, '1 math → 2 sounds → 1 math');
  await expect(page.getByRole('button', { name: 'Start mixed mission' })).toBeDisabled();
  await page.getByRole('button', { name: 'Continue with Math only' }).click();
  await expect(sounds).not.toBeChecked();
  await expectQuestionCount(page, 2);
  await expectMissionOrder(page, '1 math → 1 math');
  await expect(page.getByRole('button', { name: 'Start math mission' })).toBeEnabled();

  // A manual edit after the explicit available-only choice starts from that effective subset.
  await sounds.check();
  await expectQuestionCount(page, 4);
  await expect(page.getByRole('button', { name: 'Continue with Math only' })).toBeVisible();
  await sounds.uncheck();
  await expectQuestionCount(page, 2);
  await page.getByRole('button', { name: 'Start math mission' }).click();
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-subject', 'math');
  await page.getByRole('button', { name: 'Finish now', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Nice collecting!' })).toBeVisible();
  await expect.poll(async () => (await readSessions(page)).length).toBe(1);
  expect((await readSessions(page))[0]).toMatchObject({ plannedQuestionCount: 2, plannedComposition: [
    { subject: 'math', questions: 1 }, { subject: 'math', questions: 1 },
  ] });
});

test('mixed mode requires a subject and keeps parent-disabled subjects unavailable', async ({ page }) => {
  await seedMixed(page);
  const choices = page.getByRole('group', { name: 'Choose what to practice' });
  const sounds = choices.getByRole('checkbox', { name: 'Include Sounds' });
  const math = choices.getByRole('checkbox', { name: 'Include Math' });
  await expect(choices.getByRole('checkbox', { name: 'Include Words' })).toBeDisabled();
  await expect(choices.getByRole('checkbox', { name: 'Include Spelling' })).toBeDisabled();
  await sounds.uncheck(); await math.uncheck();
  await expect(page.getByText('Choose a subject, or ask a parent to set up questions.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start mixed mission' })).toBeDisabled();
  await expect(choices.getByRole('button', { name: 'All' })).toBeEnabled();
  await choices.getByRole('button', { name: 'All' }).click();
  await expect(sounds).toBeChecked(); await expect(math).toBeChecked();
});

test('ready mixed subset launches in parent order and records two planned subjects with one earned star', async ({ page }) => {
  await seedReadyWordsAndMath(page);
  await expectQuestionCount(page, 3);
  await expect(page.getByRole('button', { name: 'Continue with Words + Math only' })).toBeVisible();
  await page.getByRole('checkbox', { name: 'Include Sounds', exact: true }).uncheck();
  await expectQuestionCount(page, 2);
  await expectMissionOrder(page, '1 words → 1 math');
  await page.getByRole('button', { name: 'Start mixed mission' }).click();
  const mission = page.getByTestId('word-mission');
  await expect(mission).toHaveAttribute('data-subject', 'words');
  await expect(mission).toHaveAttribute('data-phase', 'assist', { timeout: 10000 });
  await page.getByTestId('answer-pod').click();
  await expect(page.getByLabel('1 Adventure Stars this mission')).toBeVisible();
  await page.getByRole('button', { name: 'Finish now', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Nice collecting!' })).toBeVisible();
  await expect.poll(async () => (await readMissionEvidence(page)).sessions.length).toBe(1);
  const evidence = await readMissionEvidence(page);
  expect(evidence.sessions[0]).toMatchObject({ plannedQuestionCount: 2, completedPromptCount: 1, endReason: 'finished_early', plannedComposition: [
    { subject: 'words', questions: 1 }, { subject: 'math', questions: 1 },
  ] });
  expect(evidence.events.map(event => event.subject)).toEqual(['words']);
  expect(evidence.grants).toHaveLength(1);
});
