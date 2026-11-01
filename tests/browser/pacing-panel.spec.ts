import { openParentSection } from './parent.helpers';
import { expect, test, type Page } from '@playwright/test';

async function openParent(page: Page) {
  const parent = page.getByRole('button', { name: /Parent area/ });
  await parent.focus(); await page.keyboard.down('Space');
  try { await expect(page.getByRole('heading', { name: 'Words for the next adventure.' })).toBeVisible(); }
  finally { await page.keyboard.up('Space'); }
  await openParentSection(page, 'profiles');
}

test('Parent pace shows saved timed completions and skips unfinished sessions without changing evidence', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Play mission' })).toBeEnabled();
  await page.evaluate(async () => {
    const request = indexedDB.open('wordship');
    const db = await new Promise<IDBDatabase>((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    const tx = db.transaction(['sessions', 'events', 'inventory'], 'readwrite');
    const start = '2026-10-18T12:00:00.000Z';
    for (const [id, endedAt, activeDurationMs] of [['timed', '2026-10-18T12:02:00.000Z', 120_000], ['unfinished', null, 0]] as const) {
      tx.objectStore('sessions').put({ id, profileId: 'local-player', seed: 1, plannedSubjects: ['math'], startedAt: start, endedAt, activeDurationMs, endReason: endedAt ? 'finished_early' : null, completedPromptCount: 1 });
      tx.objectStore('events').put({ eventId: `event-${id}`, profileId: 'local-player', deviceId: 'browser-fixture', sessionId: id, promptId: `prompt-${id}`, contentId: 'math:add:1:1', subject: 'math', phase: 'choice', attemptIndex: 0, choice: '2', firstChoice: true, priorHelp: false, replayCount: 0, inputMode: 'touch', outcome: id === 'timed' ? 'modeled_completion' : 'independent_correct', timestamp: start, activeMs: 1000 });
    }
    const inventory = tx.objectStore('inventory'), read = inventory.get('local-player');
    read.onsuccess = () => inventory.put({ ...read.result, lifetimeStars: 4 });
    await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onabort = () => reject(tx.error); });
    db.close();
  });
  await page.reload();
  await expect(page.getByRole('button', { name: 'Play mission' })).toBeEnabled();
  await openParent(page);
  const panel = page.getByRole('region', { name: 'Practice pace' });
  await expect(panel).toContainText('2 completed prompts (1 independent; 0 assisted; 1 modeled)');
  await expect(panel).toContainText('1 completion excluded');
  await expect(panel).toContainText('0.5 Stars per active minute');
  await expect(panel).toContainText('about 2m 0s');
  await expect(panel).toContainText('not a measured unlock duration');
  await expect(panel).toContainText('Salvage earning pace is not measured here.');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const records = await page.evaluate(async () => {
    const request = indexedDB.open('wordship');
    const db = await new Promise<IDBDatabase>(resolve => { request.onsuccess = () => resolve(request.result); });
    const count = db.transaction('events').objectStore('events').count();
    const result = await new Promise<number>(resolve => { count.onsuccess = () => resolve(count.result); }); db.close(); return result;
  });
  expect(records).toBe(2);
});
