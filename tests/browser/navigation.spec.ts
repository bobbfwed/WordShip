import { openParentSection } from './parent.helpers';
import { expect, test, type Page } from '@playwright/test';

async function loadedHangar(page: Page) {
  await page.goto('/');
  await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
}

async function openParent(page: Page) {
  const hold = page.getByRole('button', { name: /Parent area/ });
  await hold.focus(); await page.keyboard.down('Space');
  await expect(page.getByRole('heading', { name: 'Words for the next adventure.', exact: true })).toBeVisible({ timeout: 4500 });
  await page.keyboard.up('Space');
}

test('browser Back and Forward follow child routes and the logical hangar parent', async ({ page }) => {
  await loadedHangar(page);
  await page.getByRole('button', { name: 'Build your ship', exact: true }).click();
  await expect(page.getByTestId('builder-preview')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('button', { name: 'Play mission' })).toBeVisible();
  await page.goForward();
  await expect(page.getByTestId('builder-preview')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('button', { name: 'Play mission' })).toBeVisible();

  await page.getByRole('button', { name: 'Collection', exact: true }).click();
  await expect(page.locator('.collection-screen')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('button', { name: 'Play mission' })).toBeVisible();
});

test('reloading an internal child route returns to hangar and keeps external Back available', async ({ page }) => {
  await page.goto('about:blank');
  await loadedHangar(page);
  await page.getByRole('button', { name: 'Build your ship', exact: true }).click();
  await expect(page.getByTestId('builder-preview')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Play mission' })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL('about:blank');
});

test('Back cancels a preparing mission before its delayed play lock arrives', async ({ page }) => {
  await loadedHangar(page);
  await page.getByRole('button', { name: 'Play mission' }).click();
  await page.getByRole('button', { name: 'Math', exact: true }).click();
  await page.evaluate(() => {
    const original = navigator.locks.request.bind(navigator.locks);
    navigator.locks.request = ((...args: any[]) => {
      if (args[0] !== 'wordship-play') return (original as any)(...args);
      return new Promise((resolve, reject) => {
        (window as any).releaseLaunchLock = () => {
          navigator.locks.request = original;
          (original as any)(...args).then(resolve, reject);
        };
      });
    }) as typeof navigator.locks.request;
  });
  await page.getByRole('button', { name: 'Start math mission' }).click();
  await expect(page.getByRole('button', { name: 'Preparing mission' })).toBeDisabled();
  await page.goBack();
  await expect(page.getByRole('button', { name: 'Play mission' })).toBeVisible();
  await page.evaluate(() => (window as any).releaseLaunchLock());
  await page.getByRole('button', { name: 'Build your ship' }).click();
  await expect(page.getByTestId('builder-preview')).toBeVisible();
  await expect(page.getByTestId('word-mission')).toHaveCount(0);
});

test('Forward cannot enter Parent without the three-second hold', async ({ page }) => {
  await loadedHangar(page); await openParent(page);
  await page.getByRole('button', { name: 'Back to hangar', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Play mission' })).toBeVisible();
  await page.goForward();
  await expect(page.getByRole('button', { name: 'Play mission' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Words for the next adventure.', exact: true })).toHaveCount(0);
});

test('reloading Parent returns to hangar and does not restore its hold authorization', async ({ page }) => {
  await loadedHangar(page); await openParent(page);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Play mission' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Words for the next adventure.', exact: true })).toHaveCount(0);
});

test('browser Back keeps Parent open while a file transfer is still reading', async ({ page }) => {
  await loadedHangar(page); await openParent(page);
  await page.evaluate(() => {
    const read = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = function () {
      return new Promise<ArrayBuffer>(resolve => {
        (window as any).finishTransferRead = async () => resolve(await read.call(this));
      });
    };
  });
  await openParentSection(page, 'backups');
  await page.locator('#word-list-import').setInputFiles({ name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  const back = page.getByRole('button', { name: 'Back to hangar', exact: true });
  await expect(back).toBeDisabled();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Words for the next adventure.', exact: true })).toBeVisible();
  await expect(back).toBeDisabled();
  await page.evaluate(() => (window as any).finishTransferRead());
  await expect(back).toBeEnabled();
});

test('browser Back pauses Flight Check and repeated Back cannot finish it', async ({ page }) => {
  await loadedHangar(page);
  await page.getByRole('button', { name: 'Activities', exact: true }).click();
  await page.getByRole('button', { name: /Launch flight check/ }).click();
  const surface = page.getByTestId('flight-area');
  await expect(surface).toHaveAttribute('data-ready', 'true');
  await page.goBack();
  await expect(page.getByRole('button', { name: 'Resume flight', exact: true })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('button', { name: 'Finish Flight check', exact: true })).toBeVisible();
  await expect(surface).toBeVisible();
});

test('mission Back pauses, Resume works, Finish returns to hangar, then external Back works', async ({ page }) => {
  await page.goto('about:blank');
  await page.addInitScript(() => {
    const voice = { voiceURI: 'navigation-test', name: 'Navigation test voice', lang: 'en-US', localService: true, default: true };
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: class { onend?: (event: Event) => void; constructor(public text: string) {} } });
    Object.defineProperty(speechSynthesis, 'getVoices', { value: () => [voice] });
    Object.defineProperty(speechSynthesis, 'cancel', { value: () => {} });
    Object.defineProperty(speechSynthesis, 'speak', { value: (utterance: SpeechSynthesisUtterance) => setTimeout(() => utterance.onend?.(new Event('end') as SpeechSynthesisEvent), 30) });
  });
  await loadedHangar(page);
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['profiles', 'words'], 'readwrite');
      const profile = tx.objectStore('profiles').get('local-player');
      profile.onsuccess = () => tx.objectStore('profiles').put({ ...profile.result, voiceURI: 'navigation-test', subjectMode: 'words',
        missionComposition: [{ subject: 'words', questions: 1 }], cuesReviewed: true, pageSpeech: { mission: false } });
      const words = tx.objectStore('words').getAll();
      words.onsuccess = () => words.result.forEach(word => tx.objectStore('words').put({ ...word, active: true, audioRef: null, audioStatus: 'approved_tts:navigation-test' }));
      tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await page.reload(); await expect(page.getByRole('button', { name: 'Play mission' })).toBeVisible();
  await page.getByRole('button', { name: 'Play mission' }).click();
  await page.getByRole('button', { name: 'Start word mission', exact: true }).click();
  const mission = page.getByTestId('word-mission');
  await expect(mission).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeVisible();
  await page.goBack();
  await expect(mission).toBeVisible();
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await page.getByRole('button', { name: 'Finish now', exact: true }).click();
  await expect(page.locator('.results-screen')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('button', { name: 'Play mission' })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL('about:blank');
});

test('fresh hangar Back still reaches the preceding browser page', async ({ page }) => {
  await page.goto('about:blank');
  await loadedHangar(page);
  await page.goBack();
  await expect(page).toHaveURL('about:blank');
});
