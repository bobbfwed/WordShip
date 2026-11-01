import { expect, test, type Page } from '@playwright/test';

const composition = [{ subject: 'words', questions: 1 }, { subject: 'math', questions: 1 }];

async function setup(page: Page, options: { voiceAvailable: boolean; approvedWord: boolean; orderedComposition?: Array<{ subject: string; questions: number }> }) {
  await page.addInitScript(({ voiceAvailable }) => {
    const voice = { voiceURI: 'mixed-ready-local', name: 'Mixed ready local', lang: 'en-US', localService: true, default: true };
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: class { constructor(public text: string) {} } });
    Object.defineProperty(speechSynthesis, 'getVoices', { value: () => voiceAvailable ? [voice] : [] });
    Object.defineProperty(speechSynthesis, 'cancel', { value: () => {} });
    Object.defineProperty(speechSynthesis, 'speak', { value: (utterance: SpeechSynthesisUtterance) => setTimeout(() => utterance.onend?.(new Event('end') as SpeechSynthesisEvent), 20) });
  }, { voiceAvailable: options.voiceAvailable });
  await page.goto('/');
  await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await page.evaluate(async ({ approvedWord, orderedComposition }) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['profiles', 'words'], 'readwrite');
      const profiles = tx.objectStore('profiles'), profileRequest = profiles.get('local-player');
      profileRequest.onsuccess = () => profiles.put({ ...profileRequest.result, subjectMode: 'mixed', voiceURI: 'mixed-ready-local',
        narrationVolume: 1, cuesReviewed: true, missionComposition: orderedComposition,
        pageSpeech: { hangar: false, preflight: false, mission: false, results: false },
        subjects: { enabled: { words: true, phonics: false, math: true, spelling: false }, weights: { words: 1, phonics: 0, math: 1, spelling: 0 }, mathMax: 10, addition: true, subtraction: true } });
      const words = tx.objectStore('words'), readWords = words.getAll();
      readWords.onsuccess = () => {
        for (const word of readWords.result) words.put({ ...word, active: false });
        const source = readWords.result[0];
        words.put({ ...source, id: 'mixed-readiness-orbit', normalizedText: 'orbit', displayText: 'orbit', active: true,
          audioRef: null, audioStatus: approvedWord ? 'approved_tts:mixed-ready-local' : 'needs_preview_or_approved_clip' });
      };
      tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, { approvedWord: options.approvedWord, orderedComposition: options.orderedComposition ?? composition });
  await page.reload();
  await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Play mission' }).click();
  await page.getByRole('button', { name: 'Mixed', exact: true }).click();
}

test('blocked Words + Math stays selected until an explicit ready-subject choice; Parent still requires a hold', async ({ page }) => {
  await setup(page, { voiceAvailable: false, approvedWord: false });
  const words = page.getByRole('checkbox', { name: 'Include Words', exact: true });
  const math = page.getByRole('checkbox', { name: 'Include Math', exact: true });
  await expect(words).toBeChecked(); await expect(math).toBeChecked();
  await expect(page.getByRole('button', { name: 'Start mixed mission' })).toBeDisabled();
  const warning = page.getByRole('alert');
  await expect(warning).toContainText('Parent review needed.');
  await expect(warning).toContainText(/choose and save an available device voice/i); // Detailed requirements are screen-reader accessible.

  const parentHold = page.getByRole('button', { name: 'Parent area · hold 3 seconds' });
  await parentHold.click();
  await expect(page.getByRole('heading', { name: 'Words for the next adventure.', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Start mixed mission' })).toBeDisabled();

  await page.getByRole('button', { name: 'Continue with Math only' }).click();
  await expect(words).not.toBeChecked(); await expect(math).toBeChecked();
  await expect(page.getByRole('button', { name: 'Start math mission' })).toBeEnabled();
  await page.getByRole('button', { name: 'Start math mission' }).click();
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-subject', 'math');
});

test('reviewed Words + Math launches in parent composition order', async ({ page }) => {
  const orderedComposition = [{ subject: 'math', questions: 1 }, { subject: 'words', questions: 1 }];
  await setup(page, { voiceAvailable: true, approvedWord: true, orderedComposition });
  await expect(page.getByRole('checkbox', { name: 'Include Words', exact: true })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Include Math', exact: true })).toBeChecked();
  await expect(page.getByRole('button', { name: 'Start mixed mission' })).toBeEnabled();
  await expect(page.locator('.mission-order .sr-only')).toHaveText('Mission order: 1 math → 1 words.');
  await page.getByRole('button', { name: 'Start mixed mission' }).click();
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-subject', 'math');
});
