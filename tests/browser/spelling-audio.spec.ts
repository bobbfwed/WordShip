import { expect, test } from '@playwright/test';
import { finishSpelling, launchSpelling, seedSpelling, spellingSave } from './spelling.helpers';

test('spelling uses the selected voice and slows Replay without revealing the word or consuming input time', { tag: '@audio' }, async ({ page }) => {
  await page.clock.install(); await seedSpelling(page); await launchSpelling(page); await page.getByTestId('spelling-input').press('r');
  // Keep transport/assertion time out of the deliberately near-deadline audio check.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await page.evaluate(() => { (window as any).spellingSpeech.delay = 4000; });
  await page.getByRole('button', { name: 'Replay', exact: true }).click(); await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'announce');
  const before = Number(await page.getByRole('progressbar', { name: 'Spelling time remaining' }).getAttribute('value'));
  await page.clock.fastForward(3900); await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'announce');
  expect(await page.evaluate(() => (window as any).spellingSpeech.log)).toEqual([{ text: 'Spell rug.', rate: 1, voice: 'spelling-local' }, { text: 'Spell rug.', rate: .75, voice: 'spelling-local' }]);
  expect(await page.locator('.mission-banner').innerText()).not.toContain('rug'); await page.clock.fastForward(200); await expect(page.getByTestId('spelling-input')).toHaveJSProperty('readOnly', false);
  const after = Number(await page.getByRole('progressbar', { name: 'Spelling time remaining' }).getAttribute('value')); expect(before - after).toBeLessThan(500);
  await page.clock.resume();
  await page.evaluate(() => { (window as any).spellingSpeech.delay = 40; }); await page.getByTestId('spelling-input').pressSequentially('ug');
  await expect(page.getByLabel('1 Adventure Stars this mission', { exact: true })).toBeVisible(); await finishSpelling(page);
  expect((await spellingSave(page)).events[0]).toMatchObject({ outcome: 'independent_correct', replayCount: 1, priorHelp: false });
});

test('without narrator clips or a device voice, spelling falls back to the bundled recording and Replay preserves pitch', { tag: '@audio' }, async ({ page }) => {
  test.setTimeout(60000); const audioRequests: string[] = []; page.on('request', request => { if (request.url().includes('/assets/audio/')) audioRequests.push(request.url()); });
  await seedSpelling(page, { recording: true }); await launchSpelling(page);
  expect(audioRequests).toHaveLength(1); expect(audioRequests[0]).toContain('rug');
  expect(await page.evaluate(() => (window as any).spellingSpeech.log)).toHaveLength(0);
  await page.getByRole('button', { name: 'Replay', exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as any).spellingClips.filter((audio: HTMLAudioElement) => audio.src.startsWith('blob:')).map((audio: HTMLAudioElement) => ({ rate: audio.playbackRate, pitch: audio.preservesPitch, ended: audio.ended })))).toEqual([{ rate: .75, pitch: true, ended: true }]);
  await expect(page.getByTestId('spelling-input')).toHaveJSProperty('readOnly', false); await page.getByTestId('spelling-input').pressSequentially('rug');
  await expect(page.getByLabel('1 Adventure Stars this mission', { exact: true })).toBeVisible(); await finishSpelling(page); expect((await spellingSave(page)).grants).toHaveLength(1);
});

test('spelling audio recovery preserves its budget and a wrong letter starts the error oscillator', { tag: '@audio' }, async ({ page }) => {
  await page.clock.install(); await seedSpelling(page); await page.evaluate(() => { (window as any).spellingSpeech.fail = true; });
  await page.getByRole('button', { name: 'Play mission', exact: false }).click(); await page.getByRole('button', { name: 'Start spelling mission', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Replay audio', exact: true })).toBeVisible(); await page.clock.fastForward(60000);
  await expect(page.getByTestId('spelling-timer')).toHaveText('25s'); await expect(page.getByTestId('spelling-input')).toHaveJSProperty('readOnly', true);
  await page.evaluate(() => { (window as any).spellingSpeech.fail = false; }); await page.getByRole('button', { name: 'Replay audio', exact: true }).click();
  await expect(page.getByTestId('spelling-input')).toHaveJSProperty('readOnly', false); await page.getByTestId('spelling-input').press('x');
  await expect(page.getByText('“x” isn’t the next letter. Try another letter.', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => (window as any).spellingTones.filter((frequency: number) => frequency === 180))).toHaveLength(1);
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'choice'); await page.getByTestId('spelling-input').pressSequentially('rug');
  await expect(page.getByLabel('1 Adventure Stars this mission', { exact: true })).toBeVisible(); await finishSpelling(page); expect((await spellingSave(page)).events.map(event => event.outcome)).toEqual(['independent_incorrect', 'assisted_correct']);
});
