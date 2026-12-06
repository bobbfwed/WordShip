import { openParentSection } from './parent.helpers';
import { expect, test, type Page } from '@playwright/test';
import { withoutNarratorClips } from './voice.helpers';

type Spoken = { text: string; voice: string; rate: number };
async function spoken(page: Page): Promise<Spoken[]> {
  return page.evaluate(() => (window as unknown as { speechLog: Spoken[] }).speechLog);
}

async function speechBrowser(page: Page) {
  await withoutNarratorClips(page); // Device-voice selection, rate and ownership checks.
  await page.addInitScript(() => {
    const state = window as unknown as { speechLog: Spoken[]; speechDelay: number; speechFinished: string[] };
    state.speechLog = []; state.speechDelay = 40; state.speechFinished = [];
    const voices = [
      { voiceURI: 'local-a', name: 'Local A', lang: 'en-US', localService: true, default: true },
      { voiceURI: 'local-b', name: 'Local B', lang: 'en-US', localService: true, default: false },
      { voiceURI: 'remote', name: 'Remote', lang: 'en-US', localService: false, default: false },
    ];
    let timer: ReturnType<typeof setTimeout>;
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: class { constructor(public text: string) {} } });
    Object.defineProperty(speechSynthesis, 'getVoices', { value: () => voices });
    Object.defineProperty(speechSynthesis, 'cancel', { value: () => clearTimeout(timer) });
    Object.defineProperty(speechSynthesis, 'speak', { value: (utterance: SpeechSynthesisUtterance) => {
      state.speechLog.push({ text: utterance.text, voice: utterance.voice!.voiceURI, rate: utterance.rate });
      timer = setTimeout(() => {
        state.speechFinished.push(utterance.text);
        utterance.onend?.(new Event('end') as SpeechSynthesisEvent);
      }, state.speechDelay);
    } });
  });
  await page.goto('/');
  await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
}

async function savedProfile(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    const value = await new Promise<any>(resolve => { const request = db.transaction('profiles').objectStore('profiles').get('local-player'); request.onsuccess = () => resolve(request.result); });
    db.close(); return value;
  });
}

async function openParentDeviceSettings(page: Page) {
  const hold = page.getByRole('button', { name: 'Parent area · hold 3 seconds' });
  await hold.focus(); await page.keyboard.down('Space');
  await expect(page.getByRole('heading', { name: 'Words for the next adventure.' })).toBeVisible({ timeout: 4500 });
  await page.keyboard.up('Space');
  const details = page.locator('summary').filter({ hasText: /^Device and pilot settings$/ });
  await details.click();
  await expect(page.getByLabel('Backup device voice', { exact: true })).toBeVisible();
}

async function setParentDeviceVoice(page: Page, voiceURI: string) {
  await openParentDeviceSettings(page);
  await page.getByLabel('Backup device voice', { exact: true }).selectOption(voiceURI);
  await expect.poll(async () => (await savedProfile(page)).voiceURI).toBe(voiceURI);
  await page.getByRole('button', { name: 'Back to hangar', exact: true }).click();
}

async function reviewedWords(page: Page, precision = true) {
  await page.evaluate(async precision => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['words', 'events', 'profiles'], 'readwrite');
      const profile = tx.objectStore('profiles').get('local-player');
      profile.onsuccess = () => tx.objectStore('profiles').put({ ...profile.result, subjectMode: 'words', precision, cuesReviewed: false });
      const request = tx.objectStore('words').getAll();
      request.onsuccess = () => request.result.forEach(word => {
        tx.objectStore('words').put({ ...word, active: ['class', 'black'].includes(word.normalizedText),
          audioRef: `bundled-word-${word.normalizedText}`, audioStatus: 'approved_recording' });
        tx.objectStore('events').put({ eventId: `fixture-${word.id}`, profileId: 'local-player', deviceId: 'fixture',
          sessionId: 'fixture', promptId: `fixture-${word.id}`, contentId: word.id, subject: 'words', phase: 'assist',
          attemptIndex: 0, choice: word.normalizedText, firstChoice: false, priorHelp: true, replayCount: 0,
          inputMode: 'precision', outcome: 'modeled_completion', timestamp: new Date().toISOString(), activeMs: 0 });
      });
      tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
    }); db.close();
  }, precision);
  await page.reload();
}

test('titles, hover and focus reading use the chosen voice; page switches persist independently', { tag: '@audio' }, async ({ page }, testInfo) => {
  await speechBrowser(page);
  await expect.poll(async () => (await spoken(page)).some(entry => entry.text.startsWith('WordShip'))).toBe(true);
  await setParentDeviceVoice(page, 'local-b');
  await page.reload();
  await expect.poll(async () => (await spoken(page)).some(entry => entry.text.startsWith('WordShip') && entry.voice === 'local-b')).toBe(true);
  if (testInfo.project.name === 'desktop-chromium') {
    await page.locator('.hangar-caption small').hover();
    await expect.poll(async () => (await spoken(page)).some(entry => entry.text.startsWith('Scout') && entry.voice === 'local-b')).toBe(true);
  }
  const launch = page.getByRole('button', { name: 'Play mission' });
  if (testInfo.project.name === 'desktop-chromium') await launch.hover(); else await launch.focus();
  await expect.poll(async () => (await spoken(page)).some(entry => entry.text === 'Play mission' && entry.voice === 'local-b')).toBe(true);
  await launch.click();
  await page.getByRole('button', { name: 'Back to hangar', exact: true }).click();
  await page.getByRole('button', { name: 'Activities', exact: true }).click();
  await page.getByRole('button', { name: 'Launch flight check' }).click();
  await expect.poll(async () => (await spoken(page)).some(entry => entry.text === 'Flight Check' && entry.voice === 'local-b')).toBe(true);
  await page.getByRole('button', { name: 'Finish Flight check', exact: true }).click();
  await page.getByRole('button', { name: 'Back to hangar', exact: true }).click();
  const parentEntry = page.getByRole('button', { name: 'Parent area · hold 3 seconds' });
  await parentEntry.focus(); if (testInfo.project.name === 'desktop-chromium') await parentEntry.hover();
  await page.waitForTimeout(550);
  expect((await spoken(page)).some(entry => entry.text.includes('Parent area'))).toBe(false);
  await page.getByRole('button', { name: 'Page speech: On', exact: true }).click();
  await expect.poll(async () => (await savedProfile(page)).pageSpeech.hangar).toBe(false);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Page speech: Off' })).toBeVisible();
  await page.getByRole('button', { name: 'Play mission' }).focus();
  await page.waitForTimeout(550);
  expect(await spoken(page)).toEqual([]);
  await page.getByRole('button', { name: 'Play mission' }).click();
  await expect.poll(async () => (await spoken(page)).some(entry => entry.text === 'Ready to collect?')).toBe(true);
  await page.getByRole('button', { name: 'Page speech: On', exact: true }).click();
  await expect.poll(async () => (await savedProfile(page)).pageSpeech.preflight).toBe(false);
  await page.getByRole('button', { name: 'Back to hangar', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Page speech: Off' })).toBeVisible();
  const hold = page.getByRole('button', { name: 'Parent area · hold 3 seconds' });
  await hold.focus(); await page.keyboard.down('Space');
  await expect(page.getByRole('heading', { name: 'Words for the next adventure.' })).toBeVisible({ timeout: 4500 });
  await page.keyboard.up('Space');
  await expect(page.getByRole('button', { name: /Page speech:/ })).toHaveCount(0);
  const speechCount = (await spoken(page)).length;
  await page.getByRole('heading', { name: 'Words for the next adventure.' }).hover();
  await openParentSection(page, 'missions');
  await page.getByLabel('Block 1 questions').focus(); await page.waitForTimeout(550);
  expect((await spoken(page)).length).toBe(speechCount);
  expect((await spoken(page)).some(entry => entry.text === 'Words for the next adventure.')).toBe(false);
  await page.getByRole('button', { name: 'Save parent settings', exact: true }).click();
  await expect(page.getByText('Parent settings saved.', { exact: true })).toBeVisible();
  expect((await savedProfile(page)).pageSpeech).toMatchObject({ hangar: false, preflight: false });
});

test('Replay slows speech without revealing the answer; Help and correction slow and preserve assistance', { tag: '@audio' }, async ({ page }) => {
  await speechBrowser(page);
  await setParentDeviceVoice(page, 'local-b');
  await reviewedWords(page);
  await page.getByRole('button', { name: 'Play mission' }).click();
  await page.getByRole('button', { name: 'Start word mission', exact: true }).click();
  const mission = page.getByTestId('word-mission');
  await expect(mission).toHaveAttribute('data-phase', 'choice');
  await page.getByRole('button', { name: 'Page speech: On', exact: true }).click();
  const first = (await spoken(page)).find(entry => entry.text.startsWith('Find '))!;
  expect(first.rate).toBe(1);
  const target = first.text.replace(/^Find /, '').replace(/\.$/, '');
  await page.getByRole('button', { name: 'Replay', exact: true }).click();
  await expect.poll(async () => (await spoken(page)).filter(entry => entry.text === first.text).at(-1)?.rate).toBe(.75);
  await expect(mission).toHaveAttribute('data-phase', 'choice');
  await expect(page.locator('.modeled-pod')).toHaveCount(0);
  await expect(page.locator('.mission-banner')).not.toContainText(target);
  await expect(page.getByTestId('mission-flight')).toHaveAttribute('data-phase', 'choice');
  await page.getByTestId('answer-pod').filter({ hasText: new RegExp(`^${target}$`) }).click({ force: true });
  await expect(page.getByLabel('1 Adventure Stars this mission')).toBeVisible({ timeout: 15000 });
  expect((await spoken(page)).find(entry => entry.text === target)?.rate).toBe(1);
  await expect(mission).toHaveAttribute('data-phase', 'choice', { timeout: 7000 });
  const second = (await spoken(page)).filter(entry => entry.text.startsWith('Find ')).at(-1)!;
  expect(second.rate).toBe(1);
  const nextTarget = second.text.replace(/^Find /, '').replace(/\.$/, '');
  await page.getByTestId('answer-pod').filter({ hasNotText: new RegExp(`^${nextTarget}$`) }).click({ force: true });
  await expect(mission).toHaveAttribute('data-phase', 'choice');
  await expect.poll(async () => (await spoken(page)).find(entry => entry.text.startsWith("Let's try that one again."))?.rate).toBe(.75);
  await page.getByRole('button', { name: 'Help', exact: true }).click();
  await expect(mission).toHaveAttribute('data-phase', 'assist');
  await expect.poll(async () => (await spoken(page)).find(entry => entry.text === `Let's learn. ${nextTarget}.`)?.rate).toBe(.75);
  await expect(page.locator('.modeled-pod')).toHaveText(nextTarget);
  await expect(page.getByTestId('mission-flight')).toHaveAttribute('data-phase', 'assist');
  await page.getByTestId('answer-pod').filter({ hasText: new RegExp(`^${nextTarget}$`) }).click({ force: true });
  await expect(page.getByLabel('2 Adventure Stars this mission')).toBeVisible({ timeout: 15000 });
  await page.getByRole('button', { name: 'Finish now', exact: true }).click();
  const events = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    const events = await new Promise<any[]>(resolve => { const request = db.transaction('events').objectStore('events').getAll(); request.onsuccess = () => resolve(request.result); });
    db.close(); return events.filter(event => event.sessionId !== 'fixture');
  });
  expect(events.find(event => event.contentId.endsWith(`-${target}`))).toMatchObject({ outcome: 'independent_correct', priorHelp: false, replayCount: 1 });
  expect(events.filter(event => event.contentId.endsWith(`-${nextTarget}`)).map(event => event.outcome).sort())
    .toEqual(['assisted_correct', 'independent_incorrect']);
});

test('immediate device voice saves survive saving a draft Parent setting', async ({ page }) => {
  await speechBrowser(page);
  await openParentDeviceSettings(page);
  await openParentSection(page, 'missions');
  await page.getByLabel('Math range', { exact: true }).selectOption('5');
  await openParentSection(page, 'device');
  await page.getByLabel('Backup device voice', { exact: true }).selectOption('local-b');
  await expect.poll(async () => (await savedProfile(page)).voiceURI).toBe('local-b');
  await openParentSection(page, 'words');
  await expect(page.getByLabel('Device voice for added words', { exact: true })).toHaveValue('local-b');
  await page.getByRole('button', { name: 'Save parent settings', exact: true }).click();
  await expect(page.getByText('Parent settings saved.', { exact: true })).toBeVisible();
  expect(await savedProfile(page)).toMatchObject({ voiceURI: 'local-b', subjects: { mathMax: 5 } });
});

test('global voice overrides reviewed recordings and page speech off leaves game instructions on', { tag: '@audio' }, async ({ page }) => {
  test.setTimeout(45000);
  await speechBrowser(page);
  await setParentDeviceVoice(page, 'local-b');
  await reviewedWords(page);
  await page.getByRole('button', { name: 'Play mission' }).click();
  await expect(page.getByRole('button', { name: 'Start word mission', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Start word mission', exact: true }).click();
  const mission = page.getByTestId('word-mission');
  await expect(mission).toHaveAttribute('data-phase', 'choice');
  const log = await spoken(page), titleIndex = log.findIndex(entry => entry.text === 'Word mission');
  const promptIndex = log.findIndex(entry => entry.text.startsWith('Find '));
  expect(titleIndex).toBeGreaterThanOrEqual(0); expect(promptIndex).toBeGreaterThan(titleIndex);
  const target = log[promptIndex].text.replace(/^Find /, '').replace(/\.$/, '');
  expect(log[promptIndex].voice).toBe('local-b');
  await page.getByRole('button', { name: 'Page speech: On', exact: true }).click();
  await page.getByTestId('answer-pod').filter({ hasNotText: new RegExp(`^${target}$`) }).click({ force: true });
  await expect(page.getByLabel('2 shields', { exact: true })).toBeVisible({ timeout: 15000 });
  await expect(mission).toHaveAttribute('data-phase', 'choice');
  expect((await spoken(page)).some(entry => entry.text.startsWith("Let's try that one again. Find "))).toBe(true);
  await page.getByRole('button', { name: 'Help', exact: true }).click();
  await expect(mission).toHaveAttribute('data-phase', 'assist');
  await expect(page.getByTestId('mission-flight')).toHaveAttribute('data-phase', 'assist');
  await page.getByTestId('answer-pod').filter({ hasText: new RegExp(`^${target}$`) }).click({ force: true });
  await expect(page.getByLabel('1 Adventure Stars this mission')).toBeVisible({ timeout: 15000 });
  await page.getByRole('button', { name: 'Finish now', exact: true }).click();
  await expect.poll(async () => (await spoken(page)).some(entry => entry.text === 'Nice collecting!')).toBe(true);
  expect((await spoken(page)).every(entry => entry.voice === 'local-b')).toBe(true);
});

test('hovered and focused precision pods stay silent and preserve independent evidence', { tag: '@audio' }, async ({ page }, testInfo) => {
  await speechBrowser(page);
  await setParentDeviceVoice(page, 'local-b');
  await reviewedWords(page);
  await page.getByRole('button', { name: 'Play mission' }).click();
  await page.getByRole('button', { name: 'Start word mission', exact: true }).click();
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'choice');
  const target = (await spoken(page)).reverse().find(entry => entry.text.startsWith('Find '))!.text.replace(/^Find /, '').replace(/\.$/, '');
  const pod = page.getByTestId('answer-pod').filter({ hasText: new RegExp(`^${target}$`) });
  const speechCount = (await spoken(page)).length;
  if (testInfo.project.name === 'desktop-chromium') await pod.hover({ force: true }); else await pod.focus();
  await page.waitForTimeout(700); expect((await spoken(page)).length).toBe(speechCount);
  await expect(page.locator('.modeled-pod')).toHaveCount(0);
  await expect(page.locator('.mission-banner')).not.toContainText(target);
  await page.getByRole('button', { name: 'Page speech: On', exact: true }).click();
  await pod.click({ force: true });
  await expect(page.getByLabel('1 Adventure Stars this mission')).toBeVisible({ timeout: 15000 });
  const events = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    const events = await new Promise<any[]>(resolve => { const request = db.transaction('events').objectStore('events').getAll(); request.onsuccess = () => resolve(request.result); });
    db.close(); return events.filter(event => event.sessionId !== 'fixture');
  });
  expect(events).toHaveLength(1); expect(events[0]).toMatchObject({ outcome: 'independent_correct', firstChoice: true, priorHelp: false });
});

test('a selected remote voice speaks only with consent; until then a local voice reads instead', { tag: '@audio' }, async ({ page }) => {
  await speechBrowser(page); await reviewedWords(page);
  await setParentDeviceVoice(page, 'remote');
  await page.getByRole('button', { name: 'Hear title', exact: true }).click();
  await expect.poll(async () => (await spoken(page)).some(entry => entry.text.startsWith('WordShip') && entry.voice === 'local-a')).toBe(true);
  expect((await spoken(page)).some(entry => entry.voice === 'remote')).toBe(false);
  await page.getByRole('button', { name: 'Play mission' }).click();
  await expect(page.getByRole('button', { name: 'Start word mission', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Back to hangar', exact: true }).click();
  await openParentDeviceSettings(page);
  await page.getByLabel('Allow a remote device voice to process preview text and game narration.').check();
  await expect.poll(async () => (await savedProfile(page)).remoteVoiceConsent).toBe(true);
  await page.getByRole('button', { name: 'Back to hangar', exact: true }).click();
  await expect.poll(async () => (await spoken(page)).some(entry => entry.voice === 'remote')).toBe(true);
  await page.getByRole('button', { name: 'Play mission' }).click();
  await page.getByRole('button', { name: 'Start word mission', exact: true }).click();
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'choice');
  expect((await spoken(page)).reverse().find(entry => entry.text.startsWith('Find '))!.voice).toBe('remote');
});

test('free-steering pods remain silent when hovered through the canvas', { tag: '@audio' }, async ({ page }) => {
  await speechBrowser(page);
  await setParentDeviceVoice(page, 'local-b');
  await reviewedWords(page, false);
  await page.getByRole('button', { name: 'Play mission' }).click();
  await page.getByRole('button', { name: 'Start word mission', exact: true }).click();
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'choice');
  const pod = page.getByTestId('answer-pod').first();
  const speechCount = (await spoken(page)).length;
  await expect(pod).toHaveCSS('pointer-events', 'none');
  await pod.hover({ force: true });
  await page.waitForTimeout(700); expect((await spoken(page)).length).toBe(speechCount);
  await expect(page.locator('.modeled-pod')).toHaveCount(0);
});

test('hover reading waits for a required word prompt to finish', { tag: '@audio' }, async ({ page }) => {
  await speechBrowser(page);
  await setParentDeviceVoice(page, 'local-b');
  await reviewedWords(page);
  await page.getByRole('button', { name: 'Play mission' }).click();
  await page.evaluate(() => { (window as unknown as { speechDelay: number }).speechDelay = 1200; });
  await page.getByRole('button', { name: 'Start word mission', exact: true }).click();
  await expect.poll(async () => (await spoken(page)).some(entry => entry.text.startsWith('Find '))).toBe(true);
  await page.getByRole('button', { name: 'Replay', exact: true }).focus();
  await expect.poll(async () => (await spoken(page)).some(entry => entry.text === 'Replay')).toBe(true);
  expect(await page.evaluate(() => (window as unknown as { speechFinished: string[] }).speechFinished.some(text => text.startsWith('Find ')))).toBe(true);
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'choice');
  await expect(page.getByText('The word could not play.', { exact: false })).toHaveCount(0);
});
