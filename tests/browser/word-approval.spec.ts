import { openParentSection } from './parent.helpers';
import { expect, test } from '@playwright/test';

async function prepare(page: import('@playwright/test').Page, voices: Array<{ uri: string; name: string; local: boolean }>, previewDelay = 30, flaggedWord = false, word = 'zorp') {
  await page.addInitScript((previewDelay) => {
    const voices = [
      { voiceURI: 'approval-local', name: 'Approval local', lang: 'en-US', localService: true, default: true },
      { voiceURI: 'approval-second', name: 'Approval second', lang: 'en-US', localService: true, default: false },
      { voiceURI: 'approval-remote', name: 'Approval remote', lang: 'en-US', localService: false, default: false },
    ];
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: class { constructor(public text: string) {} } });
    Object.defineProperty(speechSynthesis, 'getVoices', { value: () => voices });
    Object.defineProperty(speechSynthesis, 'cancel', { value: () => {} });
    Object.defineProperty(speechSynthesis, 'speak', { value: (utterance: SpeechSynthesisUtterance) => {
      setTimeout(() => utterance.onend?.(new Event('end') as SpeechSynthesisEvent), previewDelay);
    } });
  }, previewDelay);
  await page.goto('/');
  await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /Parent area/ }).click({ delay: 3100 });
  await expect(page.getByRole('heading', { name: 'Words for the next adventure.' })).toBeVisible();
  await openParentSection(page, 'words');
  await page.locator('#word-paste').fill(word);
  await page.getByRole('button', { name: 'Add previewed words' }).click();
  await expect(page.getByText('Added 1 words.', { exact: false })).toBeVisible();
  const row = page.locator('article.word-row').filter({ has: page.locator('summary > strong', { hasText: new RegExp(`^${word}$`) }) });
  if (flaggedWord) {
    await row.locator('details.word-row-editor > summary').click();
    await row.getByLabel(`${word} needs pronunciation review`).check();
    await row.getByRole('button', { name: `Save ${word}`, exact: true }).click();
    await expect(row.getByText('Word saved.', { exact: true })).toBeVisible();
    await row.locator('details.word-row-editor > summary').click();
  }
  await page.locator('#parent-voice').selectOption(voices[0].uri);
  await page.getByRole('button', { name: 'Save word voice', exact: true }).click();
  await expect(page.getByText(/^Word voice saved\./)).toBeVisible();
  return row;
}

test('new words default to approved and review actions stay available while the editor is closed', { tag: '@audio' }, async ({ page }) => {
  const row = await prepare(page, [{ uri: 'approval-local', name: 'Approval local', local: true }]);
  await expect(row.getByText('Approved', { exact: true })).toBeVisible();
  await expect(row.locator('details.word-row-editor')).not.toHaveAttribute('open', '');
});

test('an explicitly flagged narrator word can be approved in two clicks without opening its editor', { tag: '@audio' }, async ({ page }) => {
  await prepare(page, [{ uri: 'approval-local', name: 'Approval local', local: true }], 30, true, 'orbit');
  await page.reload();
  await page.getByRole('button', { name: /Parent area/ }).click({ delay: 3100 });
  await expect(page.getByRole('heading', { name: 'Words for the next adventure.' })).toBeVisible();
  await openParentSection(page, 'words');
  const reviewRow = page.locator('article.word-row').filter({ has: page.locator('summary > strong', { hasText: /^orbit$/ }) });
  await expect(reviewRow.locator('.word-row-state')).toHaveText('Needs pronunciation review');
  await expect(reviewRow.locator('details.word-row-editor')).not.toHaveAttribute('open', '');
  await reviewRow.getByRole('button', { name: 'Preview orbit narrator' }).click();
  await expect(reviewRow.getByText('Preview finished.', { exact: false })).toBeVisible();
  await reviewRow.getByRole('button', { name: 'Approve orbit pronunciation' }).click();
  await expect(reviewRow.getByText('Approved', { exact: true })).toBeVisible();
  await expect(reviewRow.locator('details.word-row-editor')).not.toHaveAttribute('open', '');
});

test('words outside the narrator library can be reviewed with the selected device voice and approval follows the exact preview', { tag: '@audio' }, async ({ page }) => {
  const row = await prepare(page, [{ uri: 'approval-local', name: 'Approval local', local: true }], 30, true);
  await row.getByRole('button', { name: 'Preview zorp voice' }).click();
  await expect(row.getByText('Preview finished.', { exact: false })).toBeVisible();
  await row.getByRole('button', { name: 'Approve zorp pronunciation' }).click();
  await expect(row.getByText('Word saved.', { exact: true })).toBeVisible();
  await expect.poll(async () => page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    const words = await new Promise<any[]>(resolve => { const request = db.transaction('words').objectStore('words').getAll(); request.onsuccess = () => resolve(request.result); });
    db.close(); return words.find(word => word.normalizedText === 'zorp')?.audioStatus;
  })).toBe('approved_tts:approval-local');
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    await new Promise<void>(resolve => {
      const tx = db.transaction('words', 'readwrite'), store = tx.objectStore('words'), request = store.getAll();
      request.onsuccess = () => { for (const word of request.result) if (word.normalizedText !== 'zorp') store.put({ ...word, active: false }); };
      tx.oncomplete = () => resolve();
    });
    db.close();
  });
  await page.reload();
  await page.getByRole('button', { name: 'Play mission' }).click();
  await page.getByRole('button', { name: 'Mixed', exact: true }).click();
  const includeMath = page.getByLabel('Include Math');
  if (!(await includeMath.isChecked())) await includeMath.check();
  const includePhonics = page.getByLabel('Include Sounds');
  if (await includePhonics.isChecked()) await includePhonics.uncheck();
  await expect(page.getByRole('button', { name: 'Start mixed mission', exact: true })).toBeEnabled();
});

test('changing voice during an in-flight preview cannot complete approval', { tag: '@audio' }, async ({ page }) => {
  const row = await prepare(page, [
    { uri: 'approval-local', name: 'Approval local', local: true },
    { uri: 'approval-second', name: 'Approval second', local: true },
  ], 1200, true);
  await row.getByRole('button', { name: 'Preview zorp voice' }).click();
  await page.locator('#parent-voice').selectOption('approval-second');
  await page.getByRole('button', { name: 'Save word voice', exact: true }).click();
  await expect(page.getByText(/^Word voice saved\./)).toBeVisible();
  await expect(row.getByRole('button', { name: 'Approve zorp pronunciation' })).toBeDisabled();
  await expect(row.getByText('Preview finished.', { exact: false })).toHaveCount(0);
});

test('changing the selected voice after preview requires previewing again', { tag: '@audio' }, async ({ page }) => {
  const row = await prepare(page, [
    { uri: 'approval-local', name: 'Approval local', local: true },
    { uri: 'approval-second', name: 'Approval second', local: true },
  ], 30, true);
  await row.getByRole('button', { name: 'Preview zorp voice' }).click();
  await expect(row.getByText('Preview finished.', { exact: false })).toBeVisible();
  await page.locator('#parent-voice').selectOption('approval-second');
  await page.getByRole('button', { name: 'Save word voice', exact: true }).click();
  await expect(page.getByText(/^Word voice saved\./)).toBeVisible();
  await expect(row.getByRole('button', { name: 'Approve zorp pronunciation' })).toBeDisabled();
  await row.getByRole('button', { name: 'Preview zorp voice' }).click();
  await expect(row.getByText('Preview finished.', { exact: false })).toBeVisible();
  await row.getByRole('button', { name: 'Approve zorp pronunciation' }).click();
  await expect.poll(async () => page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    const words = await new Promise<any[]>(resolve => { const request = db.transaction('words').objectStore('words').getAll(); request.onsuccess = () => resolve(request.result); });
    db.close(); return words.find(word => word.normalizedText === 'zorp')?.audioStatus;
  })).toBe('approved_tts:approval-second');
});

test('revoking remote voice consent invalidates its completed word preview', { tag: '@audio' }, async ({ page }) => {
  const row = await prepare(page, [{ uri: 'approval-remote', name: 'Approval remote', local: false }], 30, true);
  const consent = page.getByLabel('Allow remote device speech to process word text. Recordings stay local.');
  await consent.check();
  await page.getByRole('button', { name: 'Save word voice', exact: true }).click();
  await expect(page.getByText(/^Word voice saved\./)).toBeVisible();
  await row.getByRole('button', { name: 'Preview zorp voice' }).click();
  await expect(row.getByText('Preview finished.', { exact: false })).toBeVisible();
  await consent.uncheck();
  await page.getByRole('button', { name: 'Save word voice', exact: true }).click();
  await expect(page.getByText(/^Word voice saved\./)).toBeVisible();
  await expect(row.getByRole('button', { name: 'Approve zorp pronunciation' })).toBeDisabled();
});
