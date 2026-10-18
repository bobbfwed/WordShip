import { expect, test, type CDPSession, type Page } from '@playwright/test';

test.use({ hasTouch: true });

type InventorySeed = { stars?: number; salvage?: number; ownedParts?: string[]; ownedCosmetics?: string[]; loadout?: Record<string, string> };

async function prepareBuilder(page: Page, seed: InventorySeed = {}) {
  await page.addInitScript(() => {
    const voice = { voiceURI: 'carousel-local', name: 'Carousel fixture', lang: 'en-US', localService: true, default: true };
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: class { constructor(public text: string) {} } });
    Object.defineProperty(speechSynthesis, 'getVoices', { value: () => [voice] });
    Object.defineProperty(speechSynthesis, 'cancel', { value: () => {} });
    Object.defineProperty(speechSynthesis, 'speak', { value: (utterance: SpeechSynthesisUtterance) => setTimeout(() => utterance.onend?.(new Event('end') as SpeechSynthesisEvent), 30) });
  });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Play mission' })).toBeEnabled();
  await writeInventory(page, seed);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Play mission' })).toBeEnabled();
  await page.getByRole('button', { name: 'Build your ship' }).click();
  await expect(page.getByTestId('builder-preview')).toBeVisible();
}

async function writeInventory(page: Page, seed: InventorySeed) {
  await page.evaluate(async values => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('inventory', 'readwrite'), store = tx.objectStore('inventory'), request = store.get('local-player');
      request.onsuccess = () => store.put({ ...request.result, profileId: 'local-player', progressionVersion: 5,
        lifetimeStars: values.stars ?? 0, starAdjustment: values.stars ?? 0, salvage: values.salvage ?? 0,
        ownedParts: values.ownedParts ?? [], ownedCosmetics: values.ownedCosmetics ?? [], ...(values.loadout ? { loadout: values.loadout } : {}) });
      tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, seed);
}

function carousel(page: Page) { return page.locator('.part-carousel, .part-grid').first(); }
function category(page: Page, slot: string) { return page.locator(`.builder-tabs button[data-slot="${slot}"]`); }
function part(page: Page, id: string) { return page.locator(`[data-item-id="${id}"]`); }

async function expectPartReachable(page: Page, target: ReturnType<typeof part>) {
  const region = await carousel(page).boundingBox(), card = await target.boundingBox();
  expect(region).not.toBeNull(); expect(card).not.toBeNull();
  expect(card!.x).toBeGreaterThanOrEqual(region!.x - 1);
  expect(card!.x + card!.width).toBeLessThanOrEqual(region!.x + region!.width + 1);
}

async function swipe(session: CDPSession, x1: number, x2: number, y: number) {
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x1, y }] });
  for (let step = 1; step <= 5; step++) {
    // Give Chromium an input frame between samples so this is a completed gesture.
    await new Promise(resolve => setTimeout(resolve, 20));
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x1 + (x2 - x1) * step / 5, y }] });
  }
  await new Promise(resolve => setTimeout(resolve, 20));
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function waitForCarouselRest(page: Page) {
  let previous = -1, stable = 0;
  await expect.poll(async () => {
    const left = await carousel(page).evaluate(element => element.scrollLeft);
    stable = Math.abs(left - previous) < .5 ? stable + 1 : 0;
    previous = left;
    return stable;
  }, { intervals: [50] }).toBeGreaterThanOrEqual(3);
}

test('touch swipes browse both directions without equipping a part', async ({ page }) => {
  await prepareBuilder(page, { stars: 99000, salvage: 99000 });
  await category(page, 'weapon').click();
  const region = carousel(page);
  await expect(region).toBeVisible();
  const bounds = await region.boundingBox(); expect(bounds).not.toBeNull();
  const initialScroll = await region.evaluate(element => element.scrollLeft);
  const initialLoadout = await page.getByTestId('builder-preview').getAttribute('data-loadout');
  const session = await page.context().newCDPSession(page);
  await region.evaluate(element => element.addEventListener('scrollend', () => element.setAttribute('data-scroll-ended', 'true')));

  await region.evaluate(element => element.removeAttribute('data-scroll-ended'));
  await swipe(session, bounds!.x + bounds!.width - 18, bounds!.x + 18, bounds!.y + bounds!.height / 2);
  await expect.poll(() => region.evaluate(element => element.scrollLeft)).toBeGreaterThan(initialScroll + 30);
  await expect(region).toHaveAttribute('data-scroll-ended', 'true');
  const forward = await region.evaluate(element => element.scrollLeft);
  await region.evaluate(element => element.removeAttribute('data-scroll-ended'));
  await swipe(session, bounds!.x + 18, bounds!.x + bounds!.width - 18, bounds!.y + bounds!.height / 2);
  await expect.poll(() => region.evaluate(element => element.scrollLeft)).toBeLessThan(forward - 30);
  await expect(region).toHaveAttribute('data-scroll-ended', 'true');
  await waitForCarouselRest(page);
  expect(await page.getByTestId('builder-preview').getAttribute('data-loadout')).toBe(initialLoadout);
  const nextWeapon = part(page, 'weapon.twin-needles');
  await nextWeapon.scrollIntoViewIfNeeded();
  await waitForCarouselRest(page);
  await nextWeapon.tap();
  await expect(nextWeapon).toHaveAttribute('aria-pressed', 'true');
  await session.detach();
});

test('category counts include starters, threshold unlocks, and retained ownership', async ({ page }) => {
  await prepareBuilder(page);
  await expect(category(page, 'weapon')).toHaveAccessibleName(/1 of 24 unlocked/);

  await writeInventory(page, { stars: 5 });
  await page.reload(); await page.getByRole('button', { name: 'Build your ship' }).click();
  await expect(category(page, 'weapon')).toHaveAccessibleName(/2 of 24 unlocked/);

  await writeInventory(page, { ownedParts: ['weapon:weapon.comet-lance'] });
  await page.reload(); await page.getByRole('button', { name: 'Build your ship' }).click();
  await expect(category(page, 'weapon')).toHaveAccessibleName(/2 of 24 unlocked/);
  await category(page, 'weapon').click();
  await expect(page.locator('.builder-picker-heading')).toContainText('2 of 24 unlocked');
});

test('keyboard focus reaches a retained late part and scrolls it into view', async ({ page }) => {
  await prepareBuilder(page, { ownedParts: ['weapon:weapon.comet-lance'] });
  await category(page, 'weapon').click();
  const region = carousel(page), latePart = part(page, 'weapon.comet-lance');
  await region.focus();
  for (let i = 0; i < 90 && !(await latePart.evaluate(element => element === document.activeElement)); i++) await page.keyboard.press('Tab');
  await expect(latePart).toBeFocused();
  await expectPartReachable(page, latePart);
});

test('switching categories reveals the equipped part and resizing keeps the last part reachable', async ({ page }) => {
  await prepareBuilder(page, { stars: 99000, ownedParts: ['hull:hull.voidrunner'], loadout: { hull: 'hull.voidrunner' } });
  await category(page, 'weapon').click();
  await category(page, 'hull').click();
  const region = carousel(page), equipped = part(page, 'hull.voidrunner');
  await expect(equipped).toHaveAttribute('aria-pressed', 'true');
  await expectPartReachable(page, equipped);

  await category(page, 'weapon').click();
  for (const viewport of [{ width: 320, height: 568 }, { width: 384, height: 693 }, { width: 1024, height: 768 }]) {
    await page.setViewportSize(viewport);
    const last = page.locator('[data-item-id]').last();
    await last.focus();
    await expectPartReachable(page, last);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});
