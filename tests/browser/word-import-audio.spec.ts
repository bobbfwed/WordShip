import { openParentSection } from './parent.helpers';
import { expect, test, type Page } from '@playwright/test';
import { withoutNarratorClips } from './voice.helpers';

async function setup(page: Page, options: { delay?: number; remoteOnly?: boolean } = {}) {
  await withoutNarratorClips(page); // Read-through timing is checked with the mocked device voice.
  await page.addInitScript(({ delay, remoteOnly }) => {
    const voice = { voiceURI: 'import-narrator', name: 'Import narrator', lang: 'en-US', localService: !remoteOnly, default: true };
    (window as any).__addedWordSpeech = [];
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: class { constructor(public text: string) {} } });
    const australia = { ...voice, voiceURI: 'australia', name: 'Australia', lang: 'en_AU', default: false };
    Object.defineProperty(speechSynthesis, 'getVoices', { value: () => remoteOnly ? [voice] : [australia, voice] });
    Object.defineProperty(speechSynthesis, 'cancel', { value: () => {} });
    Object.defineProperty(speechSynthesis, 'speak', { value: (utterance: SpeechSynthesisUtterance) => {
      (window as any).__addedWordSpeech.push(utterance.text);
      setTimeout(() => utterance.onend?.(new Event('end') as SpeechSynthesisEvent), delay ?? 50);
    } });
  }, options);
  await page.goto('/');
  await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /Parent area/ }).click({ delay: 3100 });
  await expect(page.getByRole('heading', { name: 'Words for the next adventure.' })).toBeVisible();
  await openParentSection(page, 'words');
  await page.evaluate(() => { (window as any).__addedWordSpeech = []; });
}

async function wordSave(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    const tx = db.transaction(['words', 'profiles']);
    const request = <T>(value: IDBRequest<T>) => new Promise<T>(resolve => { value.onsuccess = () => resolve(value.result); });
    const [words, profile] = await Promise.all([request(tx.objectStore('words').getAll()), request(tx.objectStore('profiles').get('local-player'))]);
    db.close(); return { words, voiceURI: profile.voiceURI, consent: profile.remoteVoiceConsent };
  });
}

test('adding words reads only new words in order and makes them playable without per-word approval', { tag: '@audio' }, async ({ page }) => {
  await setup(page);
  const before = (await wordSave(page)).words.find(word => word.normalizedText === 'class');
  await page.locator('#word-paste').fill('CLASS, comet; orbit, comet');
  await page.getByRole('button', { name: 'Add previewed words' }).click();
  await expect(page.getByText('Finished reading all 2 added words.')).toBeVisible();
  expect(await page.evaluate(() => (window as any).__addedWordSpeech)).toEqual(['comet', 'orbit']);
  const saved = await wordSave(page);
  // Library words need no device voice, so adding them saves no voice choice.
  expect(saved.voiceURI).toBe(''); expect(saved.consent).toBe(false);
  expect(saved.words.filter(word => ['comet', 'orbit'].includes(word.normalizedText)).map(word => word.audioStatus)).toEqual(['approved_tts:default', 'approved_tts:default']);
  expect(saved.words.find(word => word.normalizedText === 'class')).toEqual(before);
  await page.getByRole('button', { name: 'Read added words again' }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__addedWordSpeech)).toEqual(['comet', 'orbit', 'comet', 'orbit']);
  await expect(page.getByText('Finished reading all 2 added words.')).toBeVisible();
  await page.getByRole('button', { name: 'Back to hangar', exact: true }).click();
  await page.getByRole('button', { name: 'Play mission' }).click();
  await page.getByRole('button', { name: 'Words', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Start word mission', exact: true })).toBeEnabled();
});

test('Stop reading cancels the sequence while keeping all words saved and approved', { tag: '@audio' }, async ({ page }) => {
  await setup(page, { delay: 5000 });
  await page.locator('#word-paste').fill('comet, orbit');
  await page.getByRole('button', { name: 'Add previewed words' }).click();
  await expect(page.getByText('Reading 1 of 2:', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Stop reading', exact: true }).click();
  await expect(page.getByText('Reading stopped. Your added words remain saved and approved.')).toBeVisible();
  await page.waitForTimeout(5200);
  expect(await page.evaluate(() => (window as any).__addedWordSpeech)).toEqual(['comet']);
  expect((await wordSave(page)).words.filter(word => ['comet', 'orbit'].includes(word.normalizedText))).toHaveLength(2);
  await expect(page.getByRole('button', { name: 'Back to hangar', exact: true })).toBeEnabled();
});

test('leaving Parent interrupts the read-through without speaking the next word', { tag: '@audio' }, async ({ page }) => {
  await setup(page, { delay: 1000 });
  await page.locator('#word-paste').fill('comet, orbit');
  await page.getByRole('button', { name: 'Add previewed words' }).click();
  await expect(page.getByText('Reading 1 of 2:', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Back to hangar', exact: true }).click();
  await page.waitForTimeout(1200);
  expect(await page.evaluate(() => (window as any).__addedWordSpeech)).not.toContain('orbit');
});

test('adding words outside the library never silently consents to a remote-only voice', { tag: '@audio' }, async ({ page }) => {
  await setup(page, { remoteOnly: true });
  await page.locator('#word-paste').fill('zorp, quib');
  await page.getByRole('button', { name: 'Add previewed words' }).click();
  await expect(page.getByText('zorp, quib are not in WordShip’s voice library and this device has no local English voice.', { exact: false })).toBeVisible();
  expect(await page.evaluate(() => (window as any).__addedWordSpeech)).toEqual([]);
  const saved = await wordSave(page);
  expect(saved.voiceURI).toBe(''); expect(saved.consent).toBe(false);
  expect(saved.words.filter(word => ['zorp', 'quib'].includes(word.normalizedText)).every(word => word.audioStatus === 'approved_tts:default')).toBe(true);
});

test('replaying added words outside the library uses saved pronunciation corrections', { tag: '@audio' }, async ({ page }) => {
  await setup(page);
  await page.locator('#word-paste').fill('zorp');
  await page.getByRole('button', { name: 'Add previewed words' }).click();
  await expect(page.getByText('Finished reading all 1 added words.')).toBeVisible();
  const row = page.locator('article.word-row').filter({ has: page.locator('summary > strong', { hasText: /^zorp$/ }) });
  await row.locator('details.word-row-editor > summary').click();
  await row.getByLabel('zorp pronunciation override', { exact: true }).fill('zawrp');
  await row.getByRole('button', { name: 'Save zorp', exact: true }).click();
  await expect(row.getByText('Word saved.', { exact: true })).toBeVisible();
  await row.locator('details.word-row-editor > summary').click();
  await page.getByRole('button', { name: 'Read added words again' }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__addedWordSpeech)).toEqual(['zorp', 'zawrp']);
  await expect(page.getByText('Finished reading all 1 added words.')).toBeVisible();
  expect((await wordSave(page)).words.find(word => word.normalizedText === 'zorp').audioStatus).toBe('needs_review');
});
