import { expect, test, type Page } from '@playwright/test';

async function seedPilot(page: Page, stars: number) {
  await page.addInitScript(() => {
    const voice = { voiceURI: 'progress-local', name: 'Progress fixture', lang: 'en-US', localService: true, default: true };
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: class { constructor(public text: string) {} } });
    Object.defineProperty(speechSynthesis, 'getVoices', { value: () => [voice] });
    Object.defineProperty(speechSynthesis, 'cancel', { value: () => {} });
    Object.defineProperty(speechSynthesis, 'speak', { value: (utterance: SpeechSynthesisUtterance) => {
      setTimeout(() => utterance.onend?.(new Event('end') as SpeechSynthesisEvent), 40);
    } });
  });
  await page.goto('/');
  await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await page.evaluate(async stars => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['inventory', 'profiles', 'words'], 'readwrite');
      tx.objectStore('inventory').put({ profileId: 'local-player', lifetimeStars: stars });
      const profile = tx.objectStore('profiles').get('local-player');
      profile.onsuccess = () => tx.objectStore('profiles').put({ ...profile.result, subjectMode: 'words', voiceURI: 'progress-local', precision: true,
        pageSpeech: { hangar: false, flight: false, preflight: false, mission: false, results: false } });
      const words = tx.objectStore('words').getAll();
      words.onsuccess = () => words.result.forEach(word => tx.objectStore('words').put({ ...word,
        active: word.normalizedText === 'class', audioStatus: 'approved_tts:progress-local' }));
      tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
    }); db.close();
  }, stars);
  await page.reload();
  await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await openBuilder(page);
}

async function openBuilder(page: Page) { await page.locator('.ship-builder summary').click(); }

async function inventory(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    const saved = await new Promise<any>(resolve => { const request = db.transaction('inventory').objectStore('inventory').get('local-player'); request.onsuccess = () => resolve(request.result); });
    db.close(); return saved;
  });
}

test('Titan, Prism and Magma stay decorative during choices; queued Magnet activates in combat', async ({ page }, testInfo) => {
  test.setTimeout(45000); await seedPilot(page, 100);
  for (const [label, value] of [['Hull', 'titan'], ['Weapon', 'prism'], ['Engine trail', 'flare'], ['Adventure map', 'magma'], ['Burst ability', 'magnet']]) await page.getByLabel(label, { exact: true }).selectOption(value);
  await page.getByRole('button', { name: 'Equip ship', exact: true }).click(); await expect(page.getByText('Ship equipped and saved. Your stars stay yours.')).toBeVisible();
  await page.reload(); await openBuilder(page); await expect(page.getByLabel('Hull', { exact: true })).toHaveValue('titan');
  await expect(page.getByTestId('builder-preview').locator('img')).toHaveAttribute('src', /titan-classic-silver-none-prism/);
  await page.getByRole('button', { name: 'Play mission' }).click(); await page.getByRole('button', { name: 'Start teaching practice' }).click();
  const mission = page.getByTestId('word-mission'), flight = page.getByTestId('mission-flight');
  for (let i = 0; i < 3; i++) { await expect(mission).toHaveAttribute('data-phase', 'assist'); await expect(flight).toHaveAttribute('data-active-shots', '0'); await expect(flight).toHaveAttribute('data-gate', 'none');
    await page.locator('.modeled-pod').click(); await expect(mission).toHaveAttribute('data-phase', 'burst'); await expect(flight).toHaveAttribute('data-gate', 'warning');
    await expect.poll(async () => Number(await flight.getAttribute('data-active-shots'))).toBeGreaterThan(0);
    await expect(flight).toHaveAttribute('data-gate', 'moving');
    if (i === 0) await page.screenshot({ path: testInfo.outputPath('titan-prism-magma.png') });
  }
  await expect(mission).toHaveAttribute('data-phase', 'assist'); await page.getByRole('button', { name: 'Power 3/3', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Power queued', exact: true })).toBeVisible(); await expect(flight).toHaveAttribute('data-power-effect', 'none'); await expect(page.locator('.modeled-pod')).toHaveText('class');
  await page.locator('.modeled-pod').click(); await expect(mission).toHaveAttribute('data-phase', 'burst'); await expect(flight).toHaveAttribute('data-power-effect', 'magnet');
  await page.getByRole('button', { name: 'Finish now', exact: true }).click(); await expect(page.getByText('✦ 4 Build Stars', { exact: true })).toBeVisible(); expect((await inventory(page)).lifetimeStars).toBe(104);
});

test('new pilots see their next part and cannot equip locked rewards', async ({ page }) => {
  await seedPilot(page, 0);
  await expect(page.getByRole('progressbar', { name: 'Progress toward Sunrise paint + gold trail' })).toHaveAttribute('value', '0');
  await expect(page.getByLabel('Hull', { exact: true }).locator('option[value="comet"]')).toBeDisabled();
  await expect(page.getByLabel('Weapon', { exact: true }).locator('option[value="twin"]')).toBeDisabled();
  await expect(page.getByLabel('Adventure map').locator('option[value="ice"]')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Equip ship', exact: true })).toBeDisabled();
  expect((await inventory(page)).lifetimeStars).toBe(0);
});

test('equipped Ice Ring and twin cannon persist; guided completion unlocks permanent wings', async ({ page }, testInfo) => {
  await seedPilot(page, 29);
  await page.getByLabel('Paint', { exact: true }).selectOption('sunrise');
  await page.getByLabel('Weapon', { exact: true }).selectOption('twin');
  await page.getByLabel('Adventure map').selectOption('ice');
  const preview = page.getByTestId('builder-preview');
  await expect(preview.locator('img')).toHaveAttribute('src', /scout-classic-sunrise-none-twin/);
  await page.getByRole('button', { name: 'Preview engine + weapon' }).click();
  await expect(preview.locator('.weapon-preview.twin')).toBeVisible();
  await page.getByRole('button', { name: 'Equip ship', exact: true }).click();
  await expect(page.getByText('Ship equipped and saved. Your stars stay yours.')).toBeVisible();
  const saved = await inventory(page);
  expect(saved.lifetimeStars).toBe(29);
  await page.reload();
  await openBuilder(page);
  await expect(page.getByLabel('Adventure map')).toHaveValue('ice');
  await expect(page.getByLabel('Weapon', { exact: true })).toHaveValue('twin');
  await page.getByRole('button', { name: 'Play mission' }).click();
  await page.getByRole('button', { name: 'Start teaching practice' }).click();
  const flight = page.getByTestId('mission-flight');
  await expect(flight).toHaveAttribute('data-loadout', JSON.stringify(saved.loadout));
  await expect(page.locator('.modeled-pod')).toBeVisible();
  await expect(flight).toHaveAttribute('data-active-shots', '0');
  await page.locator('.modeled-pod').click();
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'burst');
  await expect.poll(async () => Number(await flight.getAttribute('data-active-shots'))).toBeGreaterThanOrEqual(2);
  await page.screenshot({ path: testInfo.outputPath('ice-ring-twin-cannon.png') });
  await page.getByRole('button', { name: 'Finish now', exact: true }).click();
  await expect(page.getByText('Unlocked: Swept wings + star decal! Try it in your hangar.')).toBeVisible();
  await page.getByRole('button', { name: 'Done · Back to hangar', exact: true }).click();
  await openBuilder(page);
  await page.getByLabel('Wings', { exact: true }).selectOption('swept');
  await page.getByLabel('Cockpit decal').selectOption('star');
  await page.getByRole('button', { name: 'Equip ship', exact: true }).click();
  await expect.poll(async () => (await inventory(page)).loadout.wings).toBe('swept');
  await page.reload();
  await openBuilder(page);
  await expect(page.getByLabel('Wings', { exact: true })).toHaveValue('swept');
  await expect(page.getByLabel('Cockpit decal')).toHaveValue('star');
  expect((await inventory(page)).lifetimeStars).toBe(30);
  await page.getByRole('button', { name: 'Launch flight check' }).click();
  await expect(page.getByTestId('flight-area')).toHaveAttribute('data-loadout', JSON.stringify((await inventory(page)).loadout));
});

test('Comet unlock reveals and assembled hull survives reload with every earned part', async ({ page }, testInfo) => {
  await seedPilot(page, 44);
  await page.getByRole('button', { name: 'Play mission' }).click();
  await page.getByRole('button', { name: 'Start teaching practice' }).click();
  await page.locator('.modeled-pod').click();
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'burst');
  await page.getByRole('button', { name: 'Finish now', exact: true }).click();
  await expect(page.getByText('Unlocked: Comet hull! Try it in your hangar.')).toBeVisible();
  await page.getByRole('button', { name: 'Done · Back to hangar', exact: true }).click();
  await openBuilder(page);
  for (const [label, value] of [['Hull', 'comet'], ['Wings', 'swept'], ['Paint', 'sunrise'], ['Cockpit decal', 'star'], ['Weapon', 'twin'], ['Adventure map', 'ice']])
    await page.getByLabel(label, { exact: true }).selectOption(value);
  await page.getByRole('button', { name: 'Equip ship', exact: true }).click();
  await expect.poll(async () => (await inventory(page)).loadout.hull).toBe('comet');
  await page.reload();
  await openBuilder(page);
  await expect(page.getByLabel('Hull', { exact: true })).toHaveValue('comet');
  const art = page.getByTestId('builder-preview').locator('img');
  await expect(art).toHaveAttribute('src', /comet-swept-sunrise-star-twin/);
  await expect.poll(() => art.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
  expect((await inventory(page)).lifetimeStars).toBe(45);
  await page.getByTestId('builder-preview').scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('comet-builder.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Launch flight check' }).click();
  await expect(page.getByTestId('flight-area')).toHaveAttribute('data-ready', 'true');
  await expect(page.getByText('Flight check. Meet your Comet.', { exact: true })).toBeVisible();
});
