import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

async function parent(page: Page) {
  await page.goto('/'); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('wordship'); r.onsuccess = () => resolve(r.result); });
    await new Promise<void>(resolve => {
      const tx = db.transaction('profiles', 'readwrite'), get = tx.objectStore('profiles').get('local-player');
      get.onsuccess = () => tx.objectStore('profiles').put({ ...get.result, nickname: 'Backup pilot', missionMinutes: 2, missionComposition: [{ subject: 'words', questions: 2 }], pageSpeech: { hangar: false, parent: false } });
      tx.oncomplete = () => resolve();
    }); db.close();
  });
  await page.reload();
  const button = page.getByRole('button', { name: 'Parent area · hold 3 seconds' });
  await button.focus(); await page.keyboard.down('Space');
  await expect(page.getByRole('heading', { name: 'Words for the next adventure.' })).toBeVisible(); await page.keyboard.up('Space');
}
async function exportFile(page: Page, name: string) {
  const downloading = page.waitForEvent('download'); await page.getByRole('button', { name, exact: true }).click();
  const download = await downloading; return { bytes: readFileSync((await download.path())!), name: download.suggestedFilename() };
}
async function expectEquippedPart(page: Page, slot: string, partId: string) {
  await page.locator(`.builder-tabs button[data-slot="${slot}"]`).click();
  const pageStatus = page.locator('.builder-pages > span');
  const [, totalText] = (await pageStatus.textContent() ?? '1 / 1').split(' / ');
  const total = Number(totalText) || 1;
  const item = page.locator(`.part-grid button[data-item-id="${partId}"]`);
  for (let index = 0; index < total; index++) {
    if (await item.count()) {
      await expect(item).toHaveAttribute('aria-pressed', 'true');
      return;
    }
    const next = page.getByRole('button', { name: 'Next parts', exact: true });
    await expect(next).toBeEnabled();
    await next.click();
  }
  throw new Error(`Equipped part ${partId} was not found in ${slot} pages.`);
}
async function seedProgress(page: Page) {
  await page.evaluate(async () => {
    const response = await fetch('/assets/audio/words/class.wav'), blob = await response.blob();
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))].map(value => value.toString(16).padStart(2, '0')).join('');
    const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('wordship'); r.onsuccess = () => resolve(r.result); });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['words', 'events', 'grants', 'sessions', 'inventory', 'audio'], 'readwrite');
      const get = tx.objectStore('words').index('byProfileWord').get(['local-player', 'class']);
      get.onsuccess = () => {
        const word = get.result, now = new Date().toISOString();
        tx.objectStore('words').put({ ...word, audioRef: 'custom-class', audioStatus: 'approved_recording' });
        tx.objectStore('audio').put({ id: 'custom-class', wordId: word.id, blob: new Blob([blob], { type: 'audio/wav' }),
          mimeType: 'audio/wav', hash, transcript: 'class', approved: true });
        tx.objectStore('sessions').put({ id: 'backup-session', profileId: 'local-player', seed: 42, plannedSubjects: ['words'],
          activeDurationMs: 1000.5, startedAt: now, endedAt: now, endReason: 'finish_now', completedPromptCount: 5 });
        for (let i = 0; i < 5; i++) {
          const promptId = `backup-prompt-${i}`, sessionId = 'backup-session', profileId = 'local-player';
          tx.objectStore('events').put({ eventId: `backup-event-${i}`, profileId, deviceId: 'fixture', sessionId, promptId,
            contentId: word.id, subject: 'words', phase: 'assist', attemptIndex: 0, choice: 'class', firstChoice: false,
            priorHelp: true, replayCount: 0, inputMode: 'precision', outcome: 'modeled_completion', timestamp: now, activeMs: 10.5 });
          tx.objectStore('grants').put({ grantKey: JSON.stringify([profileId, sessionId, promptId]), profileId, sessionId, promptId, stars: 1, createdAt: now });
        }
        // Version 4 saves used short IDs and earned legacy ownership thresholds.
        tx.objectStore('inventory').put({ profileId: 'local-player', lifetimeStars: 5, salvage: 6, progressionVersion: 4,
          loadout: { hull: 'scout', wings: 'classic', paint: 'sunrise', trail: 'gold', decal: 'none', weapon: 'pulse', map: 'starfield' } });
      };
      tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
    }); db.close();
  });
}

test('word-list download previews conflicts and merges without replacing progression', async ({ page }) => {
  await parent(page);
  const file = await exportFile(page, 'Export word list JSON'); expect(file.name).toBe('wordship-word-list.json');
  const pack = JSON.parse(file.bytes.toString());
  const black = pack.words.find((word: any) => word.normalizedText === 'black'); black.priority = 'focus'; black.introducedDate = '2026-01-01';
  pack.words.push({ ...black, id: 'imported-hello', normalizedText: 'hello', displayText: 'hello', audioRef: null, audioStatus: 'needs_preview_or_approved_clip' });
  await page.getByLabel('Preview word-list JSON (under 5 MB)').setInputFiles({ name: 'homework.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(pack)) });
  await expect(page.getByText('8 words in file · 1 new · 1 metadata conflicts.')).toBeVisible();
  await page.getByLabel('Existing words', { exact: true }).selectOption('imported');
  await page.getByRole('button', { name: 'Merge previewed word list' }).click();
  await expect(page.getByText('Imported 1 new words. Ship progress and practice history were preserved.')).toBeVisible();
  await page.locator('.word-row').filter({ has: page.locator('summary > strong', { hasText: /^black$/ }) }).locator('summary').first().click();
  await expect(page.getByLabel('black introduced date')).toHaveValue('2026-01-01');
  await expect(page.getByLabel('black priority')).toHaveValue('focus');
  await page.getByRole('button', { name: 'Back to hangar', exact: true }).click();
  await page.getByRole('button', { name: 'Collection', exact: true }).click();
  await expect(page.getByRole('progressbar', { name: 'Progress toward Twin Needles' })).toHaveAttribute('value', '0');
});

test('full ZIP restores only after confirmation and retains uploaded bytes, rewards and loadout', async ({ page }, testInfo) => {
  await parent(page); await seedProgress(page);
  const file = await exportFile(page, 'Export full backup ZIP'); expect(file.name).toBe('wordship-full-backup.zip');
  await page.getByLabel('Block 1 questions').fill('1'); await page.getByRole('button', { name: 'Save parent settings' }).click();
  await expect(page.getByText('Parent settings saved.')).toBeVisible();
  await page.getByLabel('Preview full ZIP backup (under 100 MB)').setInputFiles({ name: 'save.zip', mimeType: 'application/zip', buffer: file.bytes });
  await expect(page.getByText('Restore Backup pilot: 7 words · 5 practice events · 5 Adventure Stars · 6 Salvage · 1 uploaded recordings.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Replace save with previewed backup' })).toBeDisabled();
  await expect(page.getByLabel('Block 1 questions')).toHaveValue('1');
  await page.getByLabel('Replace the selected profile with this backup.').check();
  await page.getByRole('button', { name: 'Replace save with previewed backup' }).click();
  await expect(page.getByText('Full backup restored. Your saved history, ship, and recordings are ready.')).toBeVisible();
  await expect(page.getByLabel('Block 1 questions')).toHaveValue('2');
  const saved = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('wordship'); r.onsuccess = () => resolve(r.result); });
    const read = (name: string) => new Promise<any[]>(resolve => { const r = db.transaction(name).objectStore(name).getAll(); r.onsuccess = () => resolve(r.result); });
    const [inventory, events, grants, audio] = await Promise.all(['inventory', 'events', 'grants', 'audio'].map(read));
    const bytes = [...new Uint8Array(await audio[0].blob.arrayBuffer())]; db.close();
    return { inventory, eventCount: events.length, grantCount: grants.length, bytes };
  });
  expect(saved.inventory[0]).toMatchObject({ lifetimeStars: 5, salvage: 6 });
  expect(saved.eventCount).toBe(5); expect(saved.grantCount).toBe(5);
  expect(Buffer.from(saved.bytes)).toEqual(readFileSync('public/assets/audio/words/class.wav'));
  await page.screenshot({ path: testInfo.outputPath('backup-controls.png'), fullPage: true });
  await page.getByRole('button', { name: 'Back to hangar', exact: true }).click(); await page.reload();
  await page.getByRole('button', { name: 'Build your ship', exact: true }).click();
  await expectEquippedPart(page, 'paint', 'palette.sunset-sorbet');
  await expectEquippedPart(page, 'trail', 'trail.solar-flare');
});

test('invalid archive fails before confirmation and does not change the current settings', async ({ page }) => {
  await parent(page);
  await page.getByLabel('Preview full ZIP backup (under 100 MB)').setInputFiles({ name: 'bad.zip', mimeType: 'application/zip', buffer: Buffer.from('not a ZIP') });
  await expect(page.getByRole('button', { name: 'Replace save with previewed backup' })).toHaveCount(0);
  await expect(page.getByLabel('Block 1 questions')).toHaveValue('2');
  await expect(page.getByText('File checked. Review the preview before importing.')).toHaveCount(0);
});
