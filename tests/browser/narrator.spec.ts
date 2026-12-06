import { expect, test, type Page } from '@playwright/test';
import { openParentSection } from './parent.helpers';

// WordShip's narrator plays bundled clips from /assets/voice/. A mocked device
// voice records anything the narrator cannot say; the game reports each spoken
// line (and its source) through the public "wordship:speech" event.
type Line = { text: string; source: 'library' | 'device' | 'recording'; rate: number };

async function narratorBrowser(page: Page): Promise<string[]> {
  await page.addInitScript(() => {
    const state = window as unknown as { lines: Line[]; deviceSpeech: string[] };
    state.lines = []; state.deviceSpeech = [];
    addEventListener('wordship:speech', event => state.lines.push((event as CustomEvent<Line>).detail));
    const voice = { voiceURI: 'device-local', name: 'Device local', lang: 'en-US', localService: true, default: true };
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: class { constructor(public text: string) {} } });
    Object.defineProperty(speechSynthesis, 'getVoices', { value: () => [voice] });
    Object.defineProperty(speechSynthesis, 'cancel', { value: () => {} });
    Object.defineProperty(speechSynthesis, 'speak', { value: (utterance: SpeechSynthesisUtterance) => {
      state.deviceSpeech.push(utterance.text);
      setTimeout(() => utterance.onend?.(new Event('end') as SpeechSynthesisEvent), 40);
    } });
  });
  const clips: string[] = [];
  page.on('request', request => { const path = new URL(request.url()).pathname; if (path.startsWith('/assets/voice/')) clips.push(path); });
  await page.goto('/');
  await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  return clips;
}

const lines = (page: Page) => page.evaluate(() => (window as unknown as { lines: Line[] }).lines);
const deviceSpeech = (page: Page) => page.evaluate(() => (window as unknown as { deviceSpeech: string[] }).deviceSpeech);

/** Activates exactly these words (adding any that are not starter words) for a words-only mission. */
async function seed(page: Page, subject: 'words' | 'math', active: string[] = []) {
  await page.evaluate(async ({ subject, active }) => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['profiles', 'words', 'events'], 'readwrite');
      const profile = tx.objectStore('profiles').get('local-player');
      profile.onsuccess = () => tx.objectStore('profiles').put({ ...profile.result, subjectMode: subject, precision: true,
        voiceURI: 'device-local', missionComposition: [{ subject, questions: 2 }] });
      const words = tx.objectStore('words').getAll();
      words.onsuccess = () => {
        const all = [...words.result];
        for (const text of active) if (!all.some(word => word.normalizedText === text))
          all.push({ ...all[0], id: `narrator-${text}`, normalizedText: text, displayText: text, audioRef: null, audioStatus: 'approved_tts:default' });
        for (const word of all) {
          tx.objectStore('words').put({ ...word, active: active.includes(word.normalizedText) });
          // Reviewed words go straight to the choice phase instead of teaching.
          tx.objectStore('events').put({ eventId: `fixture-${word.id}`, profileId: 'local-player', deviceId: 'fixture', sessionId: 'fixture',
            promptId: `fixture-${word.id}`, contentId: word.id, subject: 'words', phase: 'assist', attemptIndex: 0, choice: word.normalizedText,
            firstChoice: false, priorHelp: true, replayCount: 0, inputMode: 'precision', outcome: 'modeled_completion',
            timestamp: new Date().toISOString(), activeMs: 0 });
        }
      };
      tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
    }); db.close();
  }, { subject, active });
  await page.reload();
  await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Play mission' }).click();
}

test('library words are said by the narrator even with a device voice saved', { tag: '@audio' }, async ({ page }) => {
  const clips = await narratorBrowser(page);
  await seed(page, 'words', ['class', 'black']);
  await page.getByRole('button', { name: 'Start word mission', exact: true }).click();
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'choice', { timeout: 15000 });
  const prompt = (await lines(page)).find(line => line.text.startsWith('Find '))!;
  expect(prompt).toMatchObject({ source: 'library', rate: 1 });
  const target = prompt.text.replace(/^Find /, '').replace(/\.$/, '');
  expect(['class', 'black']).toContain(target);
  expect(clips).toEqual(expect.arrayContaining(['/assets/voice/bella/words/find.mp3', `/assets/voice/bella/words/${target}.mp3`]));
  expect((await deviceSpeech(page)).filter(text => text.startsWith('Find '))).toEqual([]);
});

test('a word outside the library is said by the device voice', { tag: '@audio' }, async ({ page }) => {
  await narratorBrowser(page);
  await seed(page, 'words', ['zorp']);
  // One word starts as teaching practice: "Let's learn. zorp."
  await page.getByRole('button', { name: 'Start teaching practice', exact: true }).click();
  await expect.poll(() => deviceSpeech(page), { timeout: 15000 }).toContain("Let's learn. zorp.");
  expect((await lines(page)).find(line => line.text === "Let's learn. zorp.")).toMatchObject({ source: 'device' });
});

test('math questions are narrator sentences, not device speech', { tag: '@audio' }, async ({ page }) => {
  const clips = await narratorBrowser(page);
  await seed(page, 'math');
  await page.getByRole('button', { name: 'Start math mission', exact: true }).click();
  await expect.poll(async () => (await lines(page)).find(line => line.text.startsWith('Math.'))?.source, { timeout: 15000 }).toBe('library');
  const question = (await lines(page)).find(line => line.text.startsWith('Math.'))!.text;
  expect(question).toMatch(/^Math\. What is (zero|one|two|three|four|five|six|seven|eight|nine|ten) (plus|minus) \w+\?$/);
  await expect.poll(() => clips.some(path => path.startsWith('/assets/voice/bella/phrases/what-is-'))).toBe(true);
  expect((await deviceSpeech(page)).filter(text => text.startsWith('Math'))).toEqual([]);
});

test('page titles use the narrator clip', { tag: '@audio' }, async ({ page }) => {
  const clips = await narratorBrowser(page);
  await page.getByRole('button', { name: 'Hear title', exact: true }).click();
  await expect.poll(async () => (await lines(page)).some(line => line.text === 'WordShip hangar' && line.source === 'library')).toBe(true);
  expect(clips).toContain('/assets/voice/bella/phrases/wordship-hangar.mp3');
  expect(await deviceSpeech(page)).not.toContain('WordShip hangar');
});

test('words a parent adds from the library are read aloud by the narrator', { tag: '@audio' }, async ({ page }) => {
  await narratorBrowser(page);
  await page.getByRole('button', { name: /Parent area/ }).click({ delay: 3100 });
  await expect(page.getByRole('heading', { name: 'Words for the next adventure.' })).toBeVisible();
  await openParentSection(page, 'words');
  await page.locator('#word-paste').fill('comet, orbit');
  await page.getByRole('button', { name: 'Add previewed words' }).click();
  await expect(page.getByText('Finished reading all 2 added words.')).toBeVisible({ timeout: 15000 });
  expect((await lines(page)).filter(line => ['comet', 'orbit'].includes(line.text))).toEqual([
    { text: 'comet', source: 'library', rate: 1 }, { text: 'orbit', source: 'library', rate: 1 }]);
  expect(await deviceSpeech(page)).toEqual([]);
});
