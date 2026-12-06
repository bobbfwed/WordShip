import { expect, test, type Page } from '@playwright/test';
import { withoutNarratorClips } from './voice.helpers';

// Both viewport projects need a touch-capable browser so Phaser installs its
// touch listeners before the CDP contact sequence begins.
test.use({ hasTouch: true });

type XY = { x: number; y: number };

async function prepareMission(page: Page) {
  await withoutNarratorClips(page); // The mocked device voice reports each prompt.
  await page.addInitScript(() => {
    const voice = { voiceURI: 'touch-test', name: 'Touch test voice', lang: 'en-US', localService: true, default: true };
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: class { text: string; onend?: (event: Event) => void; rate = 1; pitch = 1; constructor(text: string) { this.text = text; } } });
    Object.defineProperty(speechSynthesis, 'getVoices', { value: () => [voice] });
    Object.defineProperty(speechSynthesis, 'cancel', { value: () => {} });
    Object.defineProperty(speechSynthesis, 'speak', { value: (utterance: SpeechSynthesisUtterance) => {
      (window as unknown as { touchPrompt: string }).touchPrompt = utterance.text;
      const delay = (window as unknown as { touchSpeechDelay?: number }).touchSpeechDelay ?? 10;
      setTimeout(() => utterance.onend?.(new Event('end') as SpeechSynthesisEvent), delay);
    } });
  });
  await page.goto('/');
  await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['profiles', 'words', 'events'], 'readwrite');
      const profile = tx.objectStore('profiles').get('local-player');
      profile.onsuccess = () => tx.objectStore('profiles').put({ ...profile.result, subjectMode: 'words', precision: false,
        voiceURI: 'touch-test', cuesReviewed: true, narrationVolume: 1, missionComposition: [{ subject: 'words', questions: 2 }],
        pageSpeech: { hangar: false, parent: false, preflight: false, mission: false, results: false } });
      const words = tx.objectStore('words').getAll();
      words.onsuccess = () => {
        const store = tx.objectStore('words'), events = tx.objectStore('events');
        events.clear();
        for (const word of words.result) {
          store.put({ ...word, active: true, priority: 'normal', audioRef: null, audioStatus: 'approved_tts:touch-test' });
          events.put({ eventId: `touch-history:${word.id}`, profileId: 'local-player', deviceId: 'touch-fixture', sessionId: 'touch-history',
            promptId: `touch-history:${word.id}`, contentId: word.id, subject: 'words', phase: 'choice', attemptIndex: 0,
            choice: word.normalizedText, firstChoice: true, priorHelp: false, replayCount: 0, inputMode: 'touch',
            outcome: 'independent_correct', timestamp: new Date().toISOString(), activeMs: 1000 });
        }
      };
      tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await page.reload();
  await page.getByRole('button', { name: 'Play mission' }).click();
  await page.getByRole('button', { name: 'Start word mission', exact: true }).click();
  const mission = page.getByTestId('word-mission');
  await expect(mission).toHaveAttribute('data-phase', 'choice', { timeout: 10000 });
  return { mission, surface: page.getByTestId('mission-flight') };
}

async function touchClient(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await page.evaluate(() => {
    const observation = window as unknown as { deliveredTouch?: XY };
    window.addEventListener('touchmove', event => {
      const touch = event.changedTouches[0];
      observation.deliveredTouch = { x: touch.clientX, y: touch.clientY };
    });
  });
  let point: XY | undefined;
  return {
    async down(at: XY) { point = at; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: at.x, y: at.y, radiusX: 2, radiusY: 2, force: 1 }] }); },
    async moveTo(at: XY) {
      if (point?.x === at.x && point.y === at.y) return;
      point = at;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ id: 1, x: at.x, y: at.y, radiusX: 2, radiusY: 2, force: 1 }] });
      // Chromium can acknowledge the CDP command before delivering its touch
      // event. Wait for the native event to reach the page.
      await expect.poll(() => page.evaluate(at => {
        const observed = (window as unknown as { deliveredTouch?: XY }).deliveredTouch;
        return Boolean(observed && Math.abs(observed.x - at.x) < .1 && Math.abs(observed.y - at.y) < .1);
      }, at), { intervals: [10, 20, 50] }).toBe(true);
    },
    async moveBy(dx: number, dy = 0) { if (!point) throw new Error('Touch is not down.'); await this.moveTo({ x: point.x + dx, y: point.y + dy }); },
    async up() { point = undefined; await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); },
    async cancel() { point = undefined; await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }); },
    close: () => cdp.detach(),
  };
}

async function collectCurrentTarget(page: Page, mission: ReturnType<typeof page.getByTestId>, surface: ReturnType<typeof page.getByTestId>, touch: Awaited<ReturnType<typeof touchClient>>) {
  const prompt = await page.evaluate(() => (window as unknown as { touchPrompt: string }).touchPrompt.replace(/^Find /, '').replace(/\.$/, ''));
  // Real speech can keep feedback gated beyond its 600 ms visual minimum.
  // Hold this fixture's confirmation long enough to inspect that transition
  // with native touch delivery and normal animation frames.
  await page.evaluate(() => { (window as unknown as { touchSpeechDelay: number }).touchSpeechDelay = 5000; });
  const target = page.getByTestId('answer-pod').filter({ hasText: new RegExp(`^${prompt}$`) });
  const canvas = surface.locator('canvas');
  // Pods begin above the playfield and the ship clamps at the playfield edge.
  // Wait until this one descends into reachable space before establishing a
  // real relative drag from the ship to the pod.
  await expect.poll(async () => {
    const canvasBox = await canvas.boundingBox(), targetBox = await target.boundingBox();
    if (!canvasBox || !targetBox) return 0;
    return (targetBox.y + targetBox.height / 2 - canvasBox.y) / canvasBox.height * 1280;
  }, { timeout: 10000 }).toBeGreaterThanOrEqual(500);
  const box = (await canvas.boundingBox())!;
  const start: XY = { x: box.x + Number(await surface.getAttribute('data-ship-x')) / 720 * box.width,
    y: box.y + Number(await surface.getAttribute('data-ship-y')) / 1280 * box.height };
  await touch.down(start);
  // Follow the visible target in small steps while holding contact. This is a
  // normal relative-drag collection, not a direct call into mission state.
  for (let attempt = 0; attempt < 60; attempt++) {
    if (await mission.getAttribute('data-phase') !== 'choice') break;
    // Collection can unmount the pod between reading the phase and this read.
    // Query immediately rather than waiting for a now-resolved label to return.
    const targetBox = await target.evaluateAll(elements => {
      const box = elements[0]?.getBoundingClientRect();
      return box ? { x: box.x, y: box.y, width: box.width, height: box.height } : null;
    });
    if (!targetBox) break;
    await touch.moveTo({ x: targetBox.x + targetBox.width / 2, y: targetBox.y + targetBox.height / 2 });
    await page.waitForTimeout(40);
  }
  await expect(mission).toHaveAttribute('data-phase', 'feedback', { timeout: 8000 });
  await expect(page.getByTestId('answer-pod')).toHaveCount(0);
}

async function savedAnswerCount(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    const result = await new Promise<{ grants: unknown[]; answers: unknown[] }>(resolve => {
      const tx = db.transaction(['grants', 'events'], 'readonly'), grants = tx.objectStore('grants').getAll(), events = tx.objectStore('events').getAll();
      tx.oncomplete = () => resolve({ grants: grants.result, answers: events.result.filter((event: { sessionId: string; outcome: string }) => event.sessionId !== 'touch-history' && event.outcome !== 'user_skipped') });
    });
    db.close(); return result;
  });
}

test('held touch keeps steering through answer save and feedback without a catch-up jump', async ({ page }) => {
  const { mission, surface } = await prepareMission(page), touch = await touchClient(page);
  await collectCurrentTarget(page, mission, surface, touch);
  const shipX = Number(await surface.getAttribute('data-ship-x'));
  // Movement while the answer is saving/celebrating updates the drag baseline,
  // but cannot move the ship or alter another answer.
  await touch.moveBy(12);
  await page.waitForTimeout(150);
  await expect(surface).toHaveAttribute('data-ship-x', String(shipX));
  await expect(mission).toHaveAttribute('data-phase', 'burst', { timeout: 8000 });
  const before = Number(await surface.getAttribute('data-ship-x'));
  await touch.moveBy(6);
  await expect.poll(async () => Number(await surface.getAttribute('data-ship-x'))).toBeGreaterThan(before);
  const after = Number(await surface.getAttribute('data-ship-x'));
  expect(after - before).toBeLessThan(40); // only the 6 CSS-pixel post-feedback move is applied
  await expect(page.getByTestId('answer-pod')).toHaveCount(0);
  await touch.up(); await touch.close();
  await page.getByRole('button', { name: 'Finish now', exact: true }).click();
  const saved = await savedAnswerCount(page);
  expect(saved.answers).toHaveLength(1); expect(saved.grants).toHaveLength(1);
});

test('a touch begun during feedback uses a fresh anchor and actual pause or cancel clears it', async ({ page }) => {
  const { mission, surface } = await prepareMission(page), touch = await touchClient(page);
  await collectCurrentTarget(page, mission, surface, touch);
  await touch.up();
  const box = (await surface.locator('canvas').boundingBox())!;
  await touch.down({ x: box.x + box.width * .18, y: box.y + box.height * .18 });
  const duringFeedback = Number(await surface.getAttribute('data-ship-x'));
  await touch.moveBy(10, 8); await page.waitForTimeout(100);
  await expect(surface).toHaveAttribute('data-ship-x', String(duringFeedback));
  await expect(mission).toHaveAttribute('data-phase', 'burst', { timeout: 8000 });
  const beforeCombatMove = Number(await surface.getAttribute('data-ship-x'));
  await touch.moveBy(6);
  await expect.poll(async () => Number(await surface.getAttribute('data-ship-x'))).toBeGreaterThan(beforeCombatMove);
  const beforePause = Number(await surface.getAttribute('data-ship-x'));
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeVisible();
  await touch.moveBy(25); await page.waitForTimeout(150);
  await expect(surface).toHaveAttribute('data-ship-x', String(beforePause));
  await touch.cancel();
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  const afterResume = Number(await surface.getAttribute('data-ship-x'));
  await page.waitForTimeout(100);
  await expect(surface).toHaveAttribute('data-ship-x', String(afterResume));
  await expect(page.getByTestId('answer-pod')).toHaveCount(0);
  await touch.close();
  await page.getByRole('button', { name: 'Finish now', exact: true }).click();
  const saved = await savedAnswerCount(page);
  expect(saved.answers).toHaveLength(1); expect(saved.grants).toHaveLength(1);
});
