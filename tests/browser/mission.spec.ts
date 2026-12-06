import { openParentSection } from './parent.helpers';
import { expect, test, type Page } from '@playwright/test';
import { withoutNarratorClips } from './voice.helpers';

async function readSave(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    const read = (store: string) => new Promise<any[]>((resolve, reject) => {
      const request = db.transaction(store).objectStore(store).getAll(); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    const [words, events, grants, inventory, sessions] = await Promise.all(['words', 'events', 'grants', 'inventory', 'sessions'].map(read));
    events.sort((left, right) => left.timestamp.localeCompare(right.timestamp) || left.attemptIndex - right.attemptIndex);
    db.close(); return { words, events, grants, inventory, sessions };
  });
}

// Test-only fixtures use the public browser storage and speech APIs, never a game debug route.
async function seed(page: Page, kind: 'recording' | 'tts', questions = 6) {
  if (kind === 'tts') await withoutNarratorClips(page); // The mocked device voice reports each prompt.
  if (kind === 'tts') await page.context().addInitScript(() => {
    const voice = { voiceURI: 'test-local', name: 'Test local voice', lang: 'en-US', localService: true, default: true };
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: class { constructor(public text: string) {} } });
    Object.defineProperty(speechSynthesis, 'getVoices', { value: () => [voice] });
    Object.defineProperty(speechSynthesis, 'cancel', { value: () => {} });
    Object.defineProperty(speechSynthesis, 'speak', { value: (utterance: SpeechSynthesisUtterance) => {
      (window as unknown as { narration: string }).narration = utterance.text;
      setTimeout(() => utterance.onend?.(new Event('end') as SpeechSynthesisEvent), 40);
    } });
  });
  await page.goto('/');
  await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await page.evaluate(async ({ kind, questions }) => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['profiles', 'words', 'events'], 'readwrite');
      const profileRequest = tx.objectStore('profiles').get('local-player');
      profileRequest.onsuccess = () => tx.objectStore('profiles').put({ ...profileRequest.result, missionComposition: [{ subject: 'words', questions }], subjectMode: 'words', precision: true, cuesReviewed: true, voiceURI: kind === 'tts' ? 'test-local' : '' });
      const wordsRequest = tx.objectStore('words').getAll();
      wordsRequest.onsuccess = () => wordsRequest.result.forEach(word => {
        tx.objectStore('words').put({ ...word, active: kind === 'tts' || word.normalizedText === 'class',
          audioRef: kind === 'tts' ? null : `bundled-word-${word.normalizedText}`,
          audioStatus: kind === 'tts' ? 'approved_tts:test-local' : 'approved_recording' });
        if (kind === 'tts') tx.objectStore('events').put({
          eventId: `fixture-${word.id}`, profileId: 'local-player', deviceId: 'fixture', sessionId: 'fixture',
          promptId: `fixture-${word.id}`, contentId: word.id, subject: 'words', phase: 'assist', attemptIndex: 0,
          choice: word.normalizedText, firstChoice: false, priorHelp: true, replayCount: 0, inputMode: 'precision',
          outcome: 'modeled_completion', timestamp: new Date().toISOString(), activeMs: 0,
        });
      });
      tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
    }); db.close();
  }, { kind, questions });
  await page.reload();
  await page.getByRole('button', { name: 'Play mission' }).click();
}

test('parent review evidence, due weighting and date survive reload and priority edits', async ({ page }, testInfo) => {
  await seed(page, 'tts');
  const due = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    const part = (type: string) => parts.find(item => item.type === type)!.value;
    const today = `${part('year')}-${part('month')}-${part('day')}`;
    const ago = (days: number) => new Date(Date.parse(today) - days * 86400000).toISOString().slice(0, 10);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['profiles', 'words', 'events'], 'readwrite');
      const profile = tx.objectStore('profiles').get('local-player');
      profile.onsuccess = () => tx.objectStore('profiles').put({ ...profile.result, timezone: 'America/Los_Angeles', pageSpeech: { parent: false } });
      const word = tx.objectStore('words').index('byProfileWord').get(['local-player', 'class']);
      word.onsuccess = () => {
        tx.objectStore('words').put({ ...word.result, introducedDate: ago(21) });
        for (let i = 0; i < 6; i++) tx.objectStore('events').put({
          eventId: `review-fixture-${i}`, profileId: 'local-player', deviceId: 'fixture', sessionId: `prior-${Math.floor(i / 2)}`,
          promptId: `review-fixture-${i}`, contentId: word.result.id, subject: 'words', phase: 'choice', attemptIndex: 0,
          choice: 'class', firstChoice: true, priorHelp: false, replayCount: i === 0 ? 1 : 0, inputMode: 'precision',
          outcome: 'independent_correct', timestamp: `${ago(i < 4 ? 2 : 1)}T12:00:0${i}Z`, activeMs: 1000,
        });
        tx.objectStore('events').put({ eventId: 'review-help', profileId: 'local-player', deviceId: 'fixture', sessionId: 'help',
          promptId: 'help', contentId: word.result.id, subject: 'words', phase: 'assist', attemptIndex: 0,
          choice: 'class', firstChoice: false, priorHelp: true, replayCount: 0, inputMode: 'precision',
          outcome: 'assisted_correct', timestamp: `${today}T12:00:00Z`, activeMs: 1000 });
      };
      tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
    });
    db.close(); return today;
  });
  const openParent = async () => {
    const hold = page.getByRole('button', { name: 'Parent area · hold 3 seconds' });
    await hold.focus(); await page.keyboard.down('Space');
    await expect(page.getByRole('heading', { name: 'Words for the next adventure.' })).toBeVisible({ timeout: 4500 });
    await page.keyboard.up('Space');
  await openParentSection(page, 'words');
  };
  await page.reload(); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await openParent();
  const row = page.locator('.word-row').filter({ has: page.locator('summary > strong', { hasText: /^class$/ }) });
  await expect(row.locator('summary').first()).toContainText('Ready for review');
  await row.locator('summary').first().click();
  await expect(row.getByText(`Review due: ${due}.`, { exact: false })).toBeVisible();
  await expect(row.getByText('relative weight 2.00:', { exact: false })).toBeVisible();
  await expect(row.getByText('First picks: 6 of 6. Completed with help: 1.', { exact: false })).toBeVisible();
  await row.getByLabel('class priority', { exact: true }).selectOption('focus');
  await row.getByRole('button', { name: 'Save class', exact: true }).click();
  await expect(row.getByText('Word saved.', { exact: true })).toBeVisible();
  await expect(row.getByText('relative weight 6.00:', { exact: false })).toBeVisible();
  await page.reload(); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await openParent(); await row.locator('summary').first().click();
  await expect(row.getByText(`Review due: ${due}.`, { exact: false })).toBeVisible();
  await expect(row.getByText('relative weight 6.00:', { exact: false })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('parent-review.png'), fullPage: true });
});

test('parent hold, import deduplication, and narrator review persist', async ({ page }, testInfo) => {
  await page.goto('/');
  await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Play mission' }).click();
  await page.getByRole('button', { name: 'Words', exact: true }).click();
  // Every starter word is in the narrator library, so a fresh install is ready to play.
  await expect(page.getByRole('button', { name: 'Start word mission', exact: true })).toBeEnabled();
  const hold = page.getByRole('button', { name: 'Parent area · hold 3 seconds' });
  await hold.click(); await expect(page.getByText('Words for the next adventure.')).not.toBeVisible();
  await hold.focus(); await page.keyboard.down('Space');
  await expect(page.getByRole('heading', { name: 'Words for the next adventure.' })).toBeVisible({ timeout: 4500 });
  await page.keyboard.up('Space');
  await openParentSection(page, 'words');
  const before = (await readSave(page)).words.find(word => word.normalizedText === 'class');
  await page.getByLabel('One word per line').fill('CLASS, orbit; orbit\nblack');
  await expect(page.getByText('1 new · 2 already present')).toBeVisible();
  await page.getByRole('button', { name: 'Add previewed words' }).click();
  await expect(page.getByText('Added 1 words.', { exact: false })).toBeVisible();
  const after = (await readSave(page)).words.find(word => word.normalizedText === 'class');
  expect(after.id).toBe(before.id); expect(after.introducedDate).toBe(before.introducedDate);
  await page.getByLabel('One word per line').fill('two words, <script>');
  await expect(page.getByRole('button', { name: 'Add previewed words' })).toBeDisabled();
  // Library words show and preview the narrator, approved by default.
  const row = page.locator('.word-row').filter({ has: page.locator('summary > strong', { hasText: /^class$/ }) });
  await expect(row.locator('summary').first()).toContainText('WordShip voice');
  await row.getByRole('button', { name: 'Preview class narrator', exact: true }).click();
  await expect(row.getByText('Preview finished.', { exact: false })).toBeVisible();
  await expect(row.getByRole('button', { name: 'Approve class pronunciation' })).toHaveCount(0);
  await expect(page.getByLabel('Block 1 questions', { exact: true })).toHaveValue('6');
  await openParentSection(page, 'missions');
  await page.getByLabel('Block 1 questions', { exact: true }).fill('8');
  await openParentSection(page, 'controls');
  await page.getByRole('button', { name: 'Save parent settings', exact: true }).click();
  await expect(page.getByText('Parent settings saved.', { exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('parent-editor.png'), fullPage: true });
  await page.reload();
  expect((await readSave(page)).words.find(word => word.normalizedText === 'class').audioStatus).not.toBe('needs_review');
  await page.getByRole('button', { name: 'Play mission' }).click();
  await expect(page.locator('.mission-summary > span:nth-child(1) strong')).toHaveText('8 questions');
  await expect(page.locator('.mission-summary > span:nth-child(2) strong')).toContainText('minutes, at your pace');
  await expect(page.getByRole('button', { name: 'Start word mission', exact: true })).toBeEnabled();
});

test('recorded teaching and Replay play at 75 percent with pitch preservation', { tag: '@audio' }, async ({ page }) => {
  await page.addInitScript(() => {
    const state = window as unknown as { recordedPlayers: HTMLAudioElement[] };
    state.recordedPlayers = [];
    const NativeAudio = window.Audio;
    window.Audio = class extends NativeAudio {
      constructor(src?: string) { super(src); state.recordedPlayers.push(this); }
    };
  });
  await seed(page, 'recording');
  await page.getByRole('button', { name: 'Start teaching practice' }).click();
  // The narrator reads the page title first, then "Let's learn." and the word.
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'assist', { timeout: 15000 });
  // Slowed words play their prepared bytes from a blob URL; page titles use narrator files.
  const clips = () => page.evaluate(() => (window as unknown as { recordedPlayers: HTMLAudioElement[] }).recordedPlayers
    .filter(audio => audio.src.startsWith('blob:')).map(audio => ({ rate: audio.playbackRate, preservesPitch: audio.preservesPitch, ended: audio.ended, src: audio.src })));
  expect(await clips()).toHaveLength(1);
  expect((await clips())[0]).toMatchObject({ rate: .75, preservesPitch: true, ended: true });
  await page.getByRole('button', { name: 'Replay', exact: true }).click();
  await expect.poll(async () => (await clips()).length).toBe(2);
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'assist');
  expect((await clips())[1]).toMatchObject({ rate: .75, preservesPitch: true, ended: true });
  expect((await clips())[1].src).toBe((await clips())[0].src);
  await page.getByRole('button', { name: 'Finish now', exact: true }).click();
});

test('approved WAV teaching capture runs through combat and saves one star', { tag: '@audio' }, async ({ page }, testInfo) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await seed(page, 'recording');
  await expect(page.getByText('Teaching practice · one word', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Start teaching practice' }).click();
  const mission = page.getByTestId('word-mission');
  // Startup now speaks the page title before the real recorded teaching cue and word.
  await expect(mission).toHaveAttribute('data-phase', 'assist', { timeout: 10000 });
  await expect(page.getByTestId('mission-flight')).toHaveAttribute('data-active-shots', '0');
  const pod = page.getByTestId('answer-pod'); await expect(pod).toHaveCount(1);
  await expect(pod).toHaveText('class');
  await page.screenshot({ path: testInfo.outputPath('teaching-mission.png') });
  await pod.click();
  await expect(mission).toHaveAttribute('data-phase', 'burst', { timeout: 7000 });
  await expect.poll(async () => Number(await page.getByTestId('mission-flight').getAttribute('data-active-shots'))).toBeGreaterThan(0);
  await expect(pod).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('combat-mission.png') });
  // Wait for the combat burst plus the next recorded instruction and word.
  await expect(mission).toHaveAttribute('data-phase', 'assist', { timeout: 12000 });
  await expect(page.getByTestId('mission-flight')).toHaveAttribute('data-active-shots', '0');
  await page.waitForTimeout(650); // A stationary ship must not complete the next teaching pod automatically.
  await expect(page.getByLabel('1 Adventure Stars this mission')).toBeVisible();
  await page.getByRole('button', { name: 'Finish now', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Nice collecting!' })).toBeVisible();
  const save = await readSave(page);
  expect(save.events.map(event => event.outcome).sort()).toEqual(['modeled_completion', 'user_skipped']);
  expect(save.events.find(event => event.outcome === 'modeled_completion').inputMode).toBe('precision'); expect(save.grants).toHaveLength(1);
  expect(save.inventory[0].lifetimeStars).toBe(1);
  expect(save.sessions[0].endReason).toBe('finished_early'); expect(errors).toEqual([]);
});

test('independent answer stays private; wrong choice then Help preserves evidence', async ({ page }, testInfo) => {
  test.setTimeout(45000);
  await seed(page, 'tts');
  await page.getByRole('button', { name: 'Start word mission', exact: true }).click();
  const mission = page.getByTestId('word-mission');
  await expect(mission).toHaveAttribute('data-phase', 'choice');
  const target = await page.evaluate(() => (window as unknown as { narration: string }).narration.replace(/^Find /, '').replace(/\.$/, ''));
  await expect(page.locator('.mission-banner')).not.toContainText(target);
  await expect(page.getByTestId('answer-pod')).toHaveCount(2);
  const wrong = page.getByTestId('answer-pod').filter({ hasNotText: new RegExp(`^${target}$`) });
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  const pausedTime = await page.locator('.mission-time').textContent();
  await page.waitForTimeout(1100);
  await expect(page.locator('.mission-time')).toHaveText(pausedTime!);
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await page.waitForTimeout(700);
  await expect(page.getByTestId('answer-pod')).toHaveCount(2);
  await expect(page.getByTestId('mission-flight')).toHaveAttribute('data-active-shots', '0');
  await page.screenshot({ path: testInfo.outputPath('independent-mission.png') });
  await wrong.click();
  await expect(page.getByLabel('2 shields', { exact: true })).toBeVisible({ timeout: 15000 });
  await expect(mission).toHaveAttribute('data-phase', 'choice');
  await page.getByRole('button', { name: 'Help', exact: true }).click();
  await expect(mission).toHaveAttribute('data-phase', 'assist');
  // React shows the phase before Phaser moves the modeled pods into their teaching positions.
  await expect(page.getByTestId('mission-flight')).toHaveAttribute('data-phase', 'assist');
  await expect(page.locator('.mission-banner')).toContainText(target);
  await page.getByTestId('answer-pod').filter({ hasText: new RegExp(`^${target}$`) }).click();
  await expect(page.getByLabel('1 Adventure Stars this mission')).toBeVisible();
  await page.getByRole('button', { name: 'Finish now', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Nice collecting!' })).toBeVisible();
  const save = await readSave(page), observed = save.events.filter(event => event.sessionId !== 'fixture');
  expect(observed.map(event => event.outcome)).toEqual(['independent_incorrect', 'assisted_correct']);
  expect(observed[0].firstChoice).toBe(true); expect(observed[1].firstChoice).toBe(false);
  expect(observed[1].priorHelp).toBe(true); expect(save.grants).toHaveLength(1);
  await page.reload(); expect((await readSave(page)).inventory[0].lifetimeStars).toBe(1);
});

test('mission lock rejects a second tab and releases after landing', async ({ page }) => {
  await seed(page, 'tts'); await page.getByRole('button', { name: 'Start word mission', exact: true }).click();
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'choice', { timeout: 10000 });
  const other = await page.context().newPage(); await other.goto('/');
  await other.getByRole('button', { name: 'Play mission' }).click();
  await other.getByRole('button', { name: 'Start word mission', exact: true }).click();
  await expect(other.getByText('A mission is already running', { exact: false })).toBeVisible();
  await page.bringToFront(); await page.getByRole('button', { name: 'Finish now', exact: true }).first().click();
  await expect(page.getByRole('heading', { name: 'Nice collecting!' })).toBeVisible();
  await other.bringToFront(); await other.getByRole('button', { name: 'Start word mission', exact: true }).click();
  await expect(other.getByTestId('word-mission')).toHaveAttribute('data-phase', 'choice', { timeout: 10000 });
  await other.close();
});

test('four long words stay readable and collectable in four staggered columns', async ({ page }, testInfo) => {
  await seed(page, 'tts');
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    await new Promise<void>(resolve => {
      const tx = db.transaction(['words', 'events'], 'readwrite'), request = tx.objectStore('words').getAll();
      request.onsuccess = () => {
        request.result.forEach(word => tx.objectStore('words').put({ ...word, active: false }));
        for (const text of ['snowboarding', 'thunderstorm', 'watermelons', 'skateboard']) {
          const word = { ...request.result[0], id: text, normalizedText: text, displayText: text, active: true };
          tx.objectStore('words').put(word);
          for (let i = 0; i < 2; i++) tx.objectStore('events').put({ eventId: `${text}:${i}`, contentId: text, profileId: 'local-player', deviceId: 'fixture',
            sessionId: 'fixture-long', promptId: `${text}:${i}`, subject: 'words', phase: 'choice', attemptIndex: 0,
            choice: text, firstChoice: true, priorHelp: false, replayCount: 0, inputMode: 'precision',
            outcome: 'independent_correct', timestamp: new Date().toISOString(), activeMs: 0 });
        }
      }; tx.oncomplete = () => resolve();
    }); db.close();
  });
  await page.reload(); await page.getByRole('button', { name: 'Play mission' }).click();
  await page.getByRole('button', { name: 'Start word mission', exact: true }).click();
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'choice');
  const labels = page.getByTestId('answer-pod'); await expect(labels).toHaveCount(4);
  await expect.poll(async () => labels.first().evaluate(element => element.getBoundingClientRect().width)).toBeGreaterThan(44);
  const boxes = await labels.evaluateAll(elements => elements.map(element => {
    const box = element.getBoundingClientRect();
    return { x: box.x, y: box.y, width: box.width, height: box.height, font: parseFloat(getComputedStyle(element).fontSize),
      fits: element.scrollWidth <= element.clientWidth, text: element.textContent };
  }));
  expect(boxes[0].font).toBeGreaterThanOrEqual(24); expect(boxes[1].font).toBeGreaterThanOrEqual(24);
  expect(boxes.every(box => box.fits)).toBe(true);
  const sorted = [...boxes].sort((a, b) => a.x - b.x);
  for (let i = 1; i < sorted.length; i++) expect(sorted[i].x).toBeGreaterThan(sorted[i - 1].x + sorted[i - 1].width);
  expect(Math.abs(sorted[0].y - sorted[1].y)).toBeGreaterThan(20);
  await page.screenshot({ path: testInfo.outputPath('long-word-mission.png') });
  await page.setViewportSize({ width: 600, height: 350 });
  await expect(page.getByText('More room for your words', { exact: true })).toBeVisible();
  await expect(labels).toHaveCount(0);
  const time = await page.locator('.mission-time').textContent();
  await page.waitForTimeout(1100); await expect(page.locator('.mission-time')).toHaveText(time!);
  await page.setViewportSize({ width: 600, height: 850 });
  await expect(page.getByText('More room for your words', { exact: true })).not.toBeVisible();
  await expect(labels).toHaveCount(4);
  const firstChoice = await labels.first().innerText(); await labels.first().click({ force: true });
  await expect.poll(async () => (await readSave(page)).events.filter(event => !event.sessionId.startsWith('fixture')).map(event => event.choice)).toEqual([firstChoice]);
  await page.getByRole('button', { name: 'Finish now', exact: true }).click();
});

test('four short words keep each word on one line without overlapping', async ({ page }) => {
  await seed(page, 'tts');
  await page.setViewportSize({ width: 412, height: 732 });
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    await new Promise<void>(resolve => {
      const tx = db.transaction(['words', 'events'], 'readwrite'), request = tx.objectStore('words').getAll();
      request.onsuccess = () => request.result.forEach(word => {
        const active = ['class', 'what', 'black', 'kids'].includes(word.normalizedText);
        tx.objectStore('words').put({ ...word, active });
        if (active) for (let i = 0; i < 2; i++) tx.objectStore('events').put({ eventId: `${word.id}:short:${i}`, contentId: word.id, profileId: 'local-player',
          deviceId: 'fixture', sessionId: 'fixture-short', promptId: `${word.id}:short:${i}`, subject: 'words', phase: 'choice', attemptIndex: 0,
          choice: word.normalizedText, firstChoice: true, priorHelp: false, replayCount: 0, inputMode: 'precision',
          outcome: 'independent_correct', timestamp: new Date().toISOString(), activeMs: 0 });
      }); tx.oncomplete = () => resolve();
    }); db.close();
  });
  await page.reload(); await page.getByRole('button', { name: 'Play mission' }).click();
  await page.getByRole('button', { name: 'Start word mission', exact: true }).click();
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'choice');
  const labels = page.getByTestId('answer-pod'); await expect(labels).toHaveCount(4);
  await expect.poll(async () => labels.first().evaluate(element => element.getBoundingClientRect().width)).toBeGreaterThan(44);
  const field = await page.locator('.mission-field').boundingBox();
  const boxes = await labels.evaluateAll(elements => elements.map(element => {
    const box = element.getBoundingClientRect(), text = element.querySelector('span')!.getClientRects();
    return { left: box.left, right: box.right, top: box.top, bottom: box.bottom, lines: new Set([...text].map(rect => Math.round(rect.top))).size,
      font: parseFloat(getComputedStyle(element).fontSize), fits: element.scrollWidth <= element.clientWidth };
  }));
  for (const box of boxes) {
    expect(box.lines).toBe(1); expect(box.font).toBeGreaterThanOrEqual(24); expect(box.fits).toBe(true);
    expect(box.left).toBeGreaterThanOrEqual(field!.x); expect(box.right).toBeLessThanOrEqual(field!.x + field!.width);
  }
  for (let i = 0; i < boxes.length; i++) for (const other of boxes.slice(i + 1)) {
    const a = boxes[i];
    expect(other.left >= a.right || other.right <= a.left || other.top >= a.bottom || other.bottom <= a.top).toBe(true);
  }
  await page.getByRole('button', { name: 'Finish now', exact: true }).click();
});

for (const key of ['a', 'd']) test(`held ${key.toUpperCase()} continues steering after answer capture and clears on blur`, async ({ page }) => {
  await seed(page, 'tts', 1); await page.getByRole('button', { name: 'Start word mission', exact: true }).click();
  const mission = page.getByTestId('word-mission'), surface = page.getByTestId('mission-flight');
  await expect(mission).toHaveAttribute('data-phase', 'choice');
  await page.getByRole('button', { name: 'Help', exact: true }).click();
  await expect(mission).toHaveAttribute('data-phase', 'assist');
  const pod = page.locator('.modeled-pod'), podBox = (await pod.boundingBox())!, canvasBox = (await surface.locator('canvas').boundingBox())!;
  const captureX = (podBox.x + podBox.width / 2 - canvasBox.x) / canvasBox.width * 720;
  await pod.click({ force: true }); await page.keyboard.down(key);
  await expect(mission).toHaveAttribute('data-phase', 'burst');
  const direction = key === 'a' ? -1 : 1;
  await expect.poll(async () => direction * (Number(await surface.getAttribute('data-ship-x')) - captureX)).toBeGreaterThan(25);
  await page.getByRole('button', { name: 'Pause', exact: true }).focus(); await surface.focus();
  await page.waitForTimeout(150); const stoppedX = Number(await surface.getAttribute('data-ship-x'));
  await page.waitForTimeout(200); expect(Number(await surface.getAttribute('data-ship-x'))).toBe(stoppedX);
  await page.keyboard.up(key); await page.getByRole('button', { name: 'Finish now', exact: true }).click();
});

test('word scene supports steering and background pause, waits past the old deadline, and offers final combat after its question', async ({ page }, testInfo) => {
  await seed(page, 'tts', 1); await page.getByRole('button', { name: 'Start word mission', exact: true }).click();
  const surface = page.getByTestId('mission-flight');
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'choice');
  const originalX = Number(await surface.getAttribute('data-ship-x'));
  if (testInfo.project.name === 'desktop-chromium') {
    await page.keyboard.down('a');
    await expect.poll(async () => Number(await surface.getAttribute('data-ship-x'))).toBeLessThan(originalX - 20);
    await page.keyboard.up('a');
  } else {
    const session = await page.context().newCDPSession(page), box = (await surface.locator('canvas').boundingBox())!;
    const x = box.x + box.width / 2, y = box.y + box.height * .85;
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - 30, y }] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(async () => Number(await surface.getAttribute('data-ship-x'))).toBeLessThan(originalX - 20);
  }
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeVisible();
  const pausedTime = await page.locator('.mission-time').textContent();
  await page.waitForTimeout(1100); await expect(page.locator('.mission-time')).toHaveText(pausedTime!);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: false }); document.dispatchEvent(new Event('visibilitychange')); });
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
  await page.clock.install(); await page.clock.fastForward(190000);
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'choice');
  await page.getByRole('button', { name: 'Help', exact: true }).click(); await expect(page.locator('.modeled-pod')).toBeVisible();
  await page.locator('.modeled-pod').click({ force: true });
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'burst');
  await expect(surface).toHaveAttribute('data-final-battle', 'waves');
  await page.getByRole('button', { name: 'Finish now', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Nice collecting!' })).toBeVisible({ timeout: 10000 });
  const save = await readSave(page), session = save.sessions[0];
  expect(session.activeDurationMs).toBeGreaterThanOrEqual(190000); expect(session.plannedQuestionCount).toBe(1); expect(session.endReason).toBe('finished_early');
  expect(save.grants).toHaveLength(1);
  expect(save.events.filter(event => event.sessionId !== 'fixture').map(event => event.outcome)).toEqual(['assisted_correct']);
});
