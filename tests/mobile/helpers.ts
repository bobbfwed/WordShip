import { expect, type Page } from '@playwright/test';

export async function seedMobileMission(page: Page, subject: 'words' | 'spelling' = 'spelling') {
  await page.addInitScript(() => {
    const voice = { voiceURI: 'mobile-test-local', name: 'Mobile test voice', lang: 'en-US', localService: true, default: true };
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: class { onend?: (event: SpeechSynthesisEvent) => void; constructor(public text: string) {} } });
    Object.defineProperty(speechSynthesis, 'getVoices', { value: () => [voice] });
    Object.defineProperty(speechSynthesis, 'cancel', { value: () => {} });
    Object.defineProperty(speechSynthesis, 'speak', { value: (utterance: SpeechSynthesisUtterance) => {
      setTimeout(() => utterance.onend?.(new Event('end') as SpeechSynthesisEvent), 30);
    } });
  });
  await page.goto('/');
  await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await page.evaluate(async (subject) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['profiles', 'words', 'events'], 'readwrite');
      const profile = tx.objectStore('profiles').get('local-player');
      profile.onsuccess = () => tx.objectStore('profiles').put({ ...profile.result, subjectMode: subject, missionComposition: [{ subject, questions: 1 }],
        precision: true, cuesReviewed: false, voiceURI: 'mobile-test-local', pageSpeech: { hangar: false, parent: false, preflight: false, mission: false, results: false },
        subjects: { enabled: { words: true, phonics: false, math: false, spelling: subject === 'spelling' }, weights: { words: subject === 'words' ? 1 : 0, phonics: 0, math: 0, spelling: subject === 'spelling' ? 1 : 0 }, mathMax: 10, addition: true, subtraction: true, mathVisuals: false } });
      const words = tx.objectStore('words').getAll();
      words.onsuccess = () => words.result.forEach(word => {
        const active = subject === 'spelling' ? word.normalizedText === 'rug' : ['rug', 'class'].includes(word.normalizedText);
        tx.objectStore('words').put({ ...word, active, audioRef: null, audioStatus: 'approved_tts:mobile-test-local' });
        if (active) {
          const timestamp = new Date(Date.now() - 7 * 86400000).toISOString();
          tx.objectStore('events').put({ eventId: `mobile-fixture-${word.normalizedText}-model`, profileId: 'local-player', deviceId: 'mobile-fixture',
            sessionId: 'mobile-fixture', promptId: `mobile-fixture-${word.normalizedText}-model`, contentId: word.id, subject: 'words', phase: 'assist', attemptIndex: 0,
            choice: word.normalizedText, firstChoice: false, priorHelp: true, replayCount: 0, inputMode: 'precision', outcome: 'modeled_completion', timestamp, activeMs: 0 });
          for (let attempt = 0; attempt < 2; attempt++) tx.objectStore('events').put({ eventId: `mobile-fixture-${word.normalizedText}-practice-${attempt}`,
            profileId: 'local-player', deviceId: 'mobile-fixture', sessionId: `mobile-fixture-${attempt}`, promptId: `mobile-fixture-${word.normalizedText}-practice-${attempt}`,
            contentId: word.id, subject: 'words', phase: 'choice', attemptIndex: 0, choice: word.normalizedText, firstChoice: true, priorHelp: false, replayCount: 0,
            inputMode: 'touch', outcome: 'independent_correct', timestamp: new Date(Date.parse(timestamp) + attempt * 86400000).toISOString(), activeMs: 0 });
        }
      });
      tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, subject);
  await page.reload();
  await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Play mission' }).click();
  await page.getByRole('button', { name: `Start ${subject === 'words' ? 'word' : 'spelling'} mission`, exact: true }).click();
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-subject', subject);
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'choice');
  if (subject === 'spelling') await expect(page.getByTestId('spelling-input')).toHaveJSProperty('readOnly', false);
}
