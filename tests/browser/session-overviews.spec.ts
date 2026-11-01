import { openParentSection } from './parent.helpers';
import { expect, test } from '@playwright/test';

async function openParent(page: import('@playwright/test').Page) {
  const entry = page.getByRole('button', { name: /Parent area/ });
  await entry.focus(); await page.keyboard.down('Space');
  await expect(page.getByRole('heading', { name: 'Words for the next adventure.' })).toBeVisible({ timeout: 15000 });
  await page.keyboard.up('Space');
  await openParentSection(page, 'profiles');
}

test('session reports start compact and disclose their profile-timed summary and evidence on demand', async ({ page }) => {
  await page.goto('/'); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    const tx = db.transaction(['sessions', 'events', 'playLogs'], 'readwrite');
    tx.objectStore('sessions').put({ id: 'report-mission', profileId: 'local-player', seed: 7, plannedSubjects: ['words'], playSessionId: 'report-play', activeDurationMs: 180000,
      startedAt: '2026-10-18T20:00:00.000Z', endedAt: '2026-10-18T20:04:00.000Z', endReason: 'finished_early', completedPromptCount: 3 });
    tx.objectStore('sessions').put({ id: 'unfinished-mission', profileId: 'local-player', seed: 8, plannedSubjects: ['words'], activeDurationMs: 80000,
      startedAt: '2026-10-19T20:00:00.000Z', endedAt: null, endReason: null, completedPromptCount: 1 });
    tx.objectStore('playLogs').put({ id: 'report-log', profileId: 'local-player', playSessionId: 'report-play', startedAt: '2026-10-18T20:00:00.000Z', updatedAt: '2026-10-18T20:11:00.000Z', endedAt: '2026-10-18T20:11:00.000Z', menuDurationMs: 60000, missionDurationMs: 240000, salvageDurationMs: 360000, missionCount: 1 });
    const event = (eventId: string, contentId: string, outcome: string, timestamp: string, replayCount = 0) => ({ eventId, profileId: 'local-player', deviceId: 'browser-fixture', sessionId: 'report-mission', promptId: `prompt-${eventId}`, contentId, subject: 'words', phase: 'choice', attemptIndex: 0, choice: contentId, firstChoice: true, priorHelp: false, replayCount, inputMode: 'touch', outcome, timestamp, activeMs: 1000 });
    tx.objectStore('events').put(event('modeled-intro', 'new-word', 'modeled_completion', '2026-10-18T20:01:00.000Z'));
    tx.objectStore('events').put(event('independent-answer', 'new-word', 'independent_correct', '2026-10-18T20:02:00.000Z', 1));
    tx.objectStore('events').put(event('guided-answer', 'familiar-word', 'assisted_correct', '2026-10-18T20:03:00.000Z', 2));
    await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); }); db.close();
  });
  await page.reload(); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible(); await openParent(page);

  const expectedDateTime = await page.evaluate(() => {
    const db = indexedDB.open('wordship');
    return new Promise<{ date: string; time: string }>(resolve => { db.onsuccess = () => {
      const request = db.result.transaction('profiles').objectStore('profiles').get('local-player');
      request.onsuccess = () => { const zone = request.result.timezone; const date = new Intl.DateTimeFormat('en-US', { timeZone: zone, dateStyle: 'medium' }).format(new Date('2026-10-18T20:00:00.000Z')); const time = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeStyle: 'short' }).format(new Date('2026-10-18T20:00:00.000Z')); db.result.close(); resolve({ date, time }); };
    }; });
  });
  const playSummary = page.locator('.session-report-list').nth(0).locator('details.session-report').filter({ has: page.locator('time[datetime="2026-10-18T20:00:00.000Z"]') });
  await expect(playSummary).toHaveCount(1);
  await expect(playSummary.locator('summary')).toContainText(expectedDateTime.date);
  await expect(playSummary.locator('summary')).toContainText(expectedDateTime.time);
  await expect(playSummary.locator('summary')).toContainText('11m 0s');
  await expect(playSummary).not.toHaveAttribute('open', '');
  await expect(playSummary.getByText(/new words introduced/)).toBeHidden();
  await playSummary.locator('summary').click();
  await expect(playSummary.getByText(/new words introduced/)).toContainText('1 new words introduced');
  await expect(playSummary.getByText(/Independent:/)).toContainText('Independent: 1 right');
  await expect(playSummary.getByText(/Guided:/)).toContainText('Guided: 1 right');
  await expect(playSummary.getByText(/replays/)).toContainText('3 replays');
  await expect(playSummary.getByText(/on Salvage Run/)).toHaveCount(1);

  const mission = page.locator('.session-report-list').nth(1).locator('details.session-report').first();
  await expect(mission.locator('summary')).toContainText(expectedDateTime.date);
  await expect(mission.locator('summary')).toContainText(expectedDateTime.time);
  await expect(mission.locator('summary')).toContainText('4m 0s');
  await expect(mission).not.toHaveAttribute('open', '');
  await expect(mission.getByText(/active · 3 questions completed/)).toBeHidden();
  await mission.locator('summary').click();
  await expect(mission.getByText(/active · 3 questions completed/)).toBeVisible();
  await expect(mission.getByText(/Independent:/)).toContainText('Independent: 1 right');
  await expect(mission.getByText(/Guided:/)).toContainText('Guided: 1 right');
  const unfinished = page.locator('.session-report-list').nth(1).locator('details.session-report').last();
  await expect(unfinished.locator('summary')).toContainText('Unfinished · 1m 20s so far');
  await expect(unfinished).not.toHaveAttribute('open', '');

  await page.reload(); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible(); await openParent(page);
  await expect(page.locator('details.session-report[open]')).toHaveCount(0);
});
