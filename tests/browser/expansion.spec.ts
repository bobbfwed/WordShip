import { expect, test, type Page } from '@playwright/test';

async function seedCollection(page: Page, complete = false) {
  await page.addInitScript(() => {
    const voice = { voiceURI: 'expansion-local', name: 'Expansion fixture', lang: 'en-US', localService: true, default: true };
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: class { constructor(public text: string) {} } });
    Object.defineProperty(speechSynthesis, 'getVoices', { value: () => [voice] });
    Object.defineProperty(speechSynthesis, 'cancel', { value: () => {} });
    Object.defineProperty(speechSynthesis, 'speak', { value: (utterance: SpeechSynthesisUtterance) => setTimeout(() => utterance.onend?.(new Event('end') as SpeechSynthesisEvent), 40) });
  });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Play mission' })).toBeEnabled();
  await page.evaluate(async complete => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['profiles', 'inventory', 'words'], 'readwrite');
      tx.objectStore('inventory').put({ profileId: 'local-player', lifetimeStars: complete ? 99000 : 0, salvage: complete ? 99000 : 0,
        progressionVersion: 5, ownedParts: [], ownedCosmetics: [] });
      const profile = tx.objectStore('profiles').get('local-player');
      profile.onsuccess = () => tx.objectStore('profiles').put({ ...profile.result, voiceURI: 'expansion-local', sampleReviewed: true, precision: true,
        pageSpeech: { hangar: false, preflight: false, mission: false, results: false, flight: false },
        missionComposition: [{ subject: 'words', questions: 5 }], subjectMode: 'words' });
      const words = tx.objectStore('words').getAll();
      words.onsuccess = () => words.result.forEach(word => tx.objectStore('words').put({ ...word, active: word.normalizedText === 'class', audioStatus: 'approved_tts:expansion-local' }));
      tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, complete);
  await page.reload(); await expect(page.getByRole('button', { name: 'Play mission' })).toBeEnabled();
}

async function category(page: Page, slot: string) {
  await page.locator(`.builder-tabs button[data-slot="${slot}"]`).click();
  await expect(page.locator('.builder-picker')).toHaveCount(1);
  await expect(page.locator('.builder-picker-heading h2')).toBeVisible();
}
async function showPart(page: Page, id: string) {
  const part = page.locator(`button[data-item-id="${id}"]`);
  const previous = page.getByRole('button', { name: 'Previous parts' });
  while (!(await previous.isDisabled())) await previous.click();
  while (!(await part.count())) {
    const next = page.getByRole('button', { name: 'Next parts' });
    if (await next.isDisabled()) throw new Error(`Part ${id} was not found in this category`);
    await next.click();
  }
  return part;
}
async function equip(page: Page, slot: string, id: string) {
  await category(page, slot);
  const button = await showPart(page, id);
  await button.click(); await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect(button).toBeEnabled();
}
async function startSalvageRun(page: Page) {
  await page.getByRole('button', { name: 'Activities', exact: true }).click();
  await page.getByRole('button', { name: 'Play Salvage Run', exact: true }).click();
}

test('expanded queues show the right next rewards and one locked builder category at a time', async ({ page }) => {
  await seedCollection(page);
  await page.getByRole('button', { name: 'Build your ship', exact: true }).click();
  await expect(page.getByRole('progressbar', { name: 'Progress toward Twin Needles', exact: true })).toHaveAttribute('max', '5');
  await expect(page.getByRole('progressbar', { name: 'Progress toward Firecracker', exact: true })).toHaveAttribute('max', '4');
  await page.setViewportSize({ width: 390, height: 664 });
  await expect(page.locator('.part-grid > .part-card')).toHaveCount(2);
  for (const [slot, count] of [['weapon', 24], ['map', 14], ['canopy', 10], ['nozzle', 10], ['paint', 24], ['paintAccent', 24], ['wings', 20]] as const) {
    await category(page, slot);
    const previous = page.getByRole('button', { name: 'Previous parts' });
    while (!(await previous.isDisabled())) await previous.click();
    const seen = new Set<string>();
    while (true) {
      const cards = page.locator('.part-grid > .part-card');
      await expect(cards).toHaveCount(Math.min(2, count - seen.size));
      expect(await page.locator('.part-grid button[aria-pressed]:disabled').count()).toBeGreaterThan(0);
      const pageIds = await page.locator('.part-grid button[data-item-id]').evaluateAll(buttons => buttons.map(button => button.getAttribute('data-item-id')!));
      pageIds.forEach(id => seen.add(id));
      expect(await cards.evaluateAll(items => items.every(card => {
        const bounds = card.getBoundingClientRect(), button = card.querySelector('button')!.getBoundingClientRect();
        return button.top >= bounds.top && button.bottom <= bounds.bottom;
      }))).toBe(true);
      const next = page.getByRole('button', { name: 'Next parts' });
      if (await next.isDisabled()) break;
      await next.click();
    }
    expect(seen.size).toBe(count);
    await expect(page.locator('.builder-pages > span')).toHaveText(`${Math.ceil(count / 2)} / ${Math.ceil(count / 2)}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test('independent palette channels and modular parts persist with late equipment', async ({ page }, info) => {
  await seedCollection(page, true);
  await page.getByRole('button', { name: 'Build your ship', exact: true }).click();
  for (const [slot, id] of [['hull', 'hull.voidrunner'], ['wings', 'wing.specter'], ['canopy', 'canopy.halo-eye'], ['nozzle', 'nozzle.royal-engine'],
    ['paint', 'palette.galaxy-pride'], ['paintAccent', 'palette.firecracker'], ['trail', 'trail.aurora-weave'], ['weapon', 'weapon.comet-lance'], ['map', 'map.solar-crown'], ['power', 'pulse.chrono-echo']]) {
    await equip(page, slot, id);
  }
  await page.reload(); await page.getByRole('button', { name: 'Build your ship', exact: true }).click();
  const preview = page.getByTestId('builder-preview');
  const saved = JSON.parse((await preview.getAttribute('data-loadout'))!);
  expect(saved).toMatchObject({ hull: 'hull.voidrunner', wings: 'wing.specter', canopy: 'canopy.halo-eye', nozzle: 'nozzle.royal-engine',
    paint: 'palette.galaxy-pride', paintAccent: 'palette.firecracker', weapon: 'weapon.comet-lance', map: 'map.solar-crown', power: 'pulse.chrono-echo' });
  await expect.poll(async () => preview.locator('canvas.modular-ship').evaluate(canvas => {
    const pixels = (canvas as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, 96, 96).data;
    return [...pixels].some((value, index) => index % 4 === 3 && value > 0);
  })).toBe(true);
  await expect.poll(async () => preview.locator('.expansion-map-preview img').evaluateAll(images => images.every(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth === 256))).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath('expanded-builder.png'), fullPage: true });
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('inventory', 'readwrite'), store = tx.objectStore('inventory'), request = store.get('local-player');
      request.onsuccess = () => store.put({ ...request.result, salvage: 0 });
      tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
    }); db.close();
  });
  await page.reload(); await page.getByRole('button', { name: 'Build your ship', exact: true }).click();
  expect(JSON.parse((await page.getByTestId('builder-preview').getAttribute('data-loadout'))!))
    .toMatchObject({ paint: 'palette.galaxy-pride', paintAccent: 'palette.firecracker' });
  await category(page, 'paintAccent');
  await expect(page.locator('button[data-item-id="palette.firecracker"]')).toBeEnabled();
  await expect(page.locator('button[data-item-id="palette.firecracker"]')).toHaveAttribute('aria-pressed', 'true');
});

for (const [weapon, pulse] of [['weapon.stream-laser', 'pulse.solar-wall'], ['weapon.twin-needles', 'pulse.chrono-echo']]) {
test(`${pulse} and its weapon stay inert until an answer is collected`, async ({ page }) => {
  test.setTimeout(60000);
  await seedCollection(page, true);
  await page.getByRole('button', { name: 'Build your ship', exact: true }).click();
  await equip(page, 'weapon', weapon); await equip(page, 'power', pulse); await equip(page, 'map', 'map.prism-rift');
  await page.getByRole('button', { name: 'Back to hangar', exact: true }).click();
  await page.getByRole('button', { name: 'Play mission' }).click(); await page.getByRole('button', { name: 'Start teaching practice' }).click();
  const mission = page.getByTestId('word-mission'), surface = page.getByTestId('mission-flight');
  for (let index = 0; index < 3; index++) {
    await expect(mission).toHaveAttribute('data-phase', 'assist'); await expect(surface).toHaveAttribute('data-active-shots', '0');
    await page.locator('.modeled-pod').click(); await expect(mission).toHaveAttribute('data-phase', 'burst');
    await expect.poll(async () => Number(await surface.getAttribute('data-active-shots'))).toBeGreaterThan(0);
  }
  await expect(mission).toHaveAttribute('data-phase', 'assist'); await page.getByRole('button', { name: 'Power 3/3', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Power queued', exact: true })).toBeVisible(); await expect(surface).toHaveAttribute('data-active-shots', '0');
  await page.locator('.modeled-pod').click(); await expect(mission).toHaveAttribute('data-phase', 'burst');
  await expect(surface).toHaveAttribute('data-power-effect', pulse);
  if (pulse === 'pulse.chrono-echo') await expect(surface).toHaveAttribute('data-chrono-source', weapon);
  await page.getByRole('button', { name: 'Finish now', exact: true }).click();
  await expect(page.locator('.earned-stars')).toContainText('4 Adventure Stars');
});
}

test('a selected beam is visible in Salvage and kills award no learning credit', async ({ page }) => {
  test.setTimeout(60000); await seedCollection(page, true);
  await page.getByRole('button', { name: 'Build your ship', exact: true }).click(); await equip(page, 'weapon', 'weapon.stream-laser');
  await page.getByRole('button', { name: 'Back to hangar', exact: true }).click();
  await startSalvageRun(page);
  const surface = page.getByTestId('flight-area'); await expect(surface).toHaveAttribute('data-ready', 'true');
  await surface.click({ position: { x: 100, y: 100 } });
  await page.keyboard.down('ArrowLeft');
  try { await expect(surface).toHaveAttribute('data-ship-x', '48'); }
  finally { await page.keyboard.up('ArrowLeft'); }
  await expect.poll(async () => Number(await surface.getAttribute('data-active-shots'))).toBeGreaterThan(0);
  const saved = () => page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    const read = (store: string) => new Promise<any[]>(resolve => { const request = db.transaction(store).objectStore(store).getAll(); request.onsuccess = () => resolve(request.result); });
    const [inventory, events, grants] = await Promise.all(['inventory', 'events', 'grants'].map(read)); db.close();
    return { inventory: inventory[0], events, grants };
  });
  await expect.poll(async () => (await saved()).inventory.salvage, { timeout: 25000 }).toBeGreaterThan(99000);
  await page.getByRole('button', { name: 'Finish Salvage Run', exact: true }).click();
  expect(await saved()).toMatchObject({ inventory: { lifetimeStars: 99000 }, events: [], grants: [] });
});

for (const exit of ['parent', 'home'] as const) test(`leaving during Salvage asset preparation through ${exit} cancels the late launch and releases its play lock`, async ({ page }) => {
  await seedCollection(page);
  let releaseAsset!: () => void;
  const held = new Promise<void>(resolve => { releaseAsset = resolve; });
  let requested = false;
  await page.route('**/assets/expansion/audio/weapons/pulse-blaster.wav', async route => {
    const response = await route.fetch(); requested = true; await held; await route.fulfill({ response });
  });
  await startSalvageRun(page);
  await expect.poll(() => requested).toBe(true);
  await expect(page.getByRole('button', { name: 'Launch flight check', exact: false })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Play Salvage Run', exact: true })).toBeDisabled();
  if (exit === 'parent') {
    await page.getByRole('button', { name: /Parent area/ }).focus(); await page.keyboard.down('Space');
    await expect(page.getByRole('heading', { name: 'Cloud Sync', exact: true })).toBeVisible(); await page.keyboard.up('Space');
  } else await page.getByRole('button', { name: 'Back to hangar', exact: true }).click();
  releaseAsset();
  await expect.poll(() => page.evaluate(() => navigator.locks.request('wordship-play', { ifAvailable: true }, lock => Boolean(lock)))).toBe(true);
  await expect(page.getByTestId('flight-area')).toHaveCount(0);
  if (exit === 'parent') await page.getByRole('button', { name: 'Back to hangar', exact: true }).click();
  await page.getByRole('button', { name: 'Activities', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Play Salvage Run', exact: true })).toBeEnabled();
});

for (const exit of ['parent', 'home'] as const) test(`leaving preflight during mission sound preparation through ${exit} cancels the late mission`, async ({ page }) => {
  await seedCollection(page);
  let releaseAsset!: () => void;
  const held = new Promise<void>(resolve => { releaseAsset = resolve; });
  let requested = false;
  await page.route('**/assets/expansion/audio/weapons/pulse-blaster.wav', async route => {
    const response = await route.fetch(); requested = true; await held; await route.fulfill({ response });
  });
  await page.getByRole('button', { name: 'Play mission' }).click();
  await page.getByRole('button', { name: 'Start teaching practice', exact: true }).click();
  await expect.poll(() => requested).toBe(true);
  if (exit === 'parent') {
    await page.getByRole('button', { name: /Parent area/ }).focus(); await page.keyboard.down('Space');
    await expect(page.getByRole('heading', { name: 'Cloud Sync', exact: true })).toBeVisible(); await page.keyboard.up('Space');
  } else await page.getByRole('button', { name: 'Back to hangar', exact: true }).click();
  releaseAsset();
  await expect.poll(() => page.evaluate(() => navigator.locks.request('wordship-play', { ifAvailable: true }, lock => Boolean(lock)))).toBe(true);
  await expect(page.getByTestId('word-mission')).toHaveCount(0);
  if (exit === 'parent') await page.getByRole('button', { name: 'Back to hangar', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Play mission' })).toBeEnabled();
});
