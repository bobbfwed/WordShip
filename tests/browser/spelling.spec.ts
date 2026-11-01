import { openParentSection } from './parent.helpers';
import { expect, test } from '@playwright/test';
import { finishSpelling, launchSpelling, openSpellingParent, seedSpelling, spellingSave } from './spelling.helpers';

test('parent adds a spelling block to existing missions and completions persist with separate reports', async ({ page }) => {
  test.setTimeout(60000); await seedSpelling(page, { configured: false }); await openSpellingParent(page);
  await page.getByRole('checkbox', { name: 'Enable Spelling', exact: true }).check(); await page.getByRole('button', { name: 'Add question block' }).click();
  await page.getByLabel('Block 4 subject', { exact: true }).selectOption('spelling');
  for (let i = 4; i > 1; i--) await page.getByRole('button', { name: `Move block ${i} earlier`, exact: true }).click();
  await page.getByRole('button', { name: 'Save parent settings', exact: true }).click(); await expect(page.getByText('Parent settings saved.', { exact: true })).toBeVisible();
  await page.getByLabel('Block 1 questions', { exact: true }).fill('2');
  await expect(page.getByText('Unsaved parent settings. Save to keep your changes.', { exact: true })).toBeVisible();
  await expect(page.getByText('Parent settings saved.', { exact: true })).toHaveCount(0);
  await page.getByLabel('Block 1 questions', { exact: true }).fill('1');
  await page.getByRole('button', { name: 'Save parent settings', exact: true }).click();
  await expect(page.getByText('Parent settings saved.', { exact: true })).toBeVisible();
  expect((await spellingSave(page)).profile.missionComposition).toEqual([{ subject: 'spelling', questions: 1 }, { subject: 'words', questions: 6 }, { subject: 'phonics', questions: 2 }, { subject: 'math', questions: 4 }]);
  await page.reload(); await openSpellingParent(page);
  await expect(page.getByRole('checkbox', { name: 'Enable Spelling', exact: true })).toBeChecked();
  await expect(page.getByLabel('Block 1 subject', { exact: true })).toHaveValue('spelling');
  await expect(page.getByLabel('Block 1 questions', { exact: true })).toHaveValue('1');
  await page.getByRole('button', { name: 'Back to hangar', exact: true }).click(); await page.getByRole('button', { name: 'Play mission', exact: false }).click();
  await page.getByRole('button', { name: 'Spelling', exact: true }).click(); await page.getByRole('button', { name: 'Start spelling mission', exact: true }).click();
  const input = page.getByTestId('spelling-input'); await expect(input).toHaveJSProperty('readOnly', false); await expect(input).toBeFocused();
  await expect(page.getByTestId('answer-pod')).toHaveCount(0); expect(await page.locator('.mission-banner').innerText()).not.toContain('rug');
  await input.pressSequentially('rug'); await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'burst');
  await expect(page.getByTestId('mission-flight')).toBeFocused(); await finishSpelling(page);
  await page.getByRole('button', { name: 'Done · Back to hangar', exact: true }).click(); await page.reload(); await openSpellingParent(page);
  await openParentSection(page, 'profiles');
  const report = page.locator('details.session-report').filter({ has: page.getByText('Spelling: 1 words completed · 0 wrong letters · 0 timeouts', { exact: true }) }).first();
  await report.locator('summary').click();
  await expect(report.getByText('Spelling: 1 words completed · 0 wrong letters · 0 timeouts', { exact: true })).toBeVisible();
  const saved = await spellingSave(page); expect(saved.events).toHaveLength(1); expect(saved.events[0]).toMatchObject({ subject: 'spelling', outcome: 'independent_correct' }); expect(saved.grants).toHaveLength(1);
});

test('typing protects capitals, R, WASD and Backspace, rejects repeat and bulk input, and preserves letters after mistakes', async ({ page }) => {
  await seedSpelling(page, { word: 'draw' }); await launchSpelling(page);
  const input = page.getByTestId('spelling-input'), surface = page.getByTestId('mission-flight');
  const position = await surface.evaluate(element => [element.dataset.shipX, element.dataset.shipY]);
  await input.fill('draw'); await expect(input).toHaveValue('');
  await input.fill('d'); await expect(input).toHaveValue('d'); await input.press('Backspace'); await expect(input).toHaveValue('');
  expect(await input.evaluate(element => {
    const data = new DataTransfer(); data.setData('text/plain', 'draw');
    return !element.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  })).toBe(true);
  await input.focus(); await page.keyboard.down('Shift'); await page.keyboard.down('d'); await page.keyboard.down('d'); await page.keyboard.up('d'); await page.keyboard.up('Shift');
  await expect(input).toHaveValue('d'); await input.press('Backspace'); await expect(input).toHaveValue(''); await input.press('d'); await input.press('a');
  await expect(page.getByText('“a” isn’t the next letter. Try another letter.', { exact: true })).toBeVisible(); await expect(input).toHaveValue('d');
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'choice');
  await input.press('r'); await expect(input).toHaveValue('dr');
  expect(await page.evaluate(() => (window as any).spellingSpeech.log.length)).toBe(1);
  expect(await surface.evaluate(element => [element.dataset.shipX, element.dataset.shipY])).toEqual(position);
  await input.pressSequentially('aw'); await expect(page.getByLabel('1 Adventure Stars this mission', { exact: true })).toBeVisible(); await finishSpelling(page);
  const saved = await spellingSave(page); expect(saved.events.map(event => event.outcome)).toEqual(['independent_incorrect', 'assisted_correct']); expect(saved.events[1].spelling).toMatchObject({ correctPrefix: 'draw', mistakes: 1 }); expect(saved.grants).toHaveLength(1);
});

test('spelling timeout stops input without a star and keeps the prefix for a fresh supported retry', async ({ page }) => {
  await page.clock.install(); await seedSpelling(page); await launchSpelling(page); const input = page.getByTestId('spelling-input'); await input.press('r');
  await page.clock.fastForward(15001); await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'spelling-timeout');
  await expect(input).toHaveValue('r'); await input.pressSequentially('ug'); await expect(input).toHaveValue('r');
  expect((await spellingSave(page)).grants).toHaveLength(0);
  await page.getByRole('button', { name: 'Try this word again', exact: true }).click(); await expect(input).toHaveJSProperty('readOnly', false); await expect(input).toBeFocused(); await expect(input).toHaveValue('r');
  expect(Number(await page.getByRole('progressbar', { name: 'Spelling time remaining' }).getAttribute('value'))).toBeGreaterThan(14000);
  await input.pressSequentially('ug'); await expect(page.getByLabel('1 Adventure Stars this mission', { exact: true })).toBeVisible(); await finishSpelling(page);
  expect((await spellingSave(page)).events.map(event => event.outcome)).toEqual(['timed_out', 'assisted_correct']);
});

test('first-letter transition time and each letter attempt reset the visible countdown', async ({ page }) => {
  await page.clock.install(); await seedSpelling(page); await launchSpelling(page);
  const input = page.getByTestId('spelling-input'), timer = page.getByTestId('spelling-timer');
  await expect(timer).toHaveText('25s'); await page.clock.fastForward(24000);
  await expect(timer).toHaveText('1s'); await input.press('r'); await expect(timer).toHaveText('15s');
  await page.clock.fastForward(14000); await expect(timer).toHaveText('1s');
  await input.press('x'); await expect(input).toHaveJSProperty('readOnly', false); await expect(timer).toHaveText('15s');
  await page.clock.fastForward(14000); await input.press('u'); await expect(timer).toHaveText('15s');
  await input.press('g'); await expect(page.getByLabel('1 Adventure Stars this mission', { exact: true })).toBeVisible();
  await finishSpelling(page);
  expect((await spellingSave(page)).events.map(event => event.outcome)).toEqual(['independent_incorrect', 'assisted_correct']);
});

test('explicit and background pauses stop the spelling timer and reject input until resuming', async ({ page }) => {
  await page.clock.install(); await seedSpelling(page); await launchSpelling(page); const input = page.getByTestId('spelling-input'), timer = page.getByTestId('spelling-timer');
  await input.press('r'); await page.getByRole('button', { name: 'Pause', exact: true }).click(); const before = await timer.innerText();
  await page.clock.fastForward(30000); await input.press('u'); await expect(input).toHaveValue('r'); await expect(timer).toHaveText(before);
  await page.getByRole('button', { name: 'Resume', exact: true }).click(); await expect(input).toBeFocused(); await expect(input).toHaveJSProperty('readOnly', false);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  const background = await timer.innerText(); await page.clock.fastForward(30000); await expect(timer).toHaveText(background);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  await expect(input).toHaveJSProperty('readOnly', false); await input.pressSequentially('ug'); await expect(page.getByLabel('1 Adventure Stars this mission', { exact: true })).toBeVisible(); await finishSpelling(page);
  expect((await spellingSave(page)).events[0].outcome).toBe('independent_correct');
});

test('Help reveals copy practice but its typing limit and modeled reward remain separate from recognition', async ({ page }) => {
  await page.clock.install(); await seedSpelling(page); await launchSpelling(page); await page.getByRole('button', { name: 'Help', exact: true }).click();
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'assist'); await expect(page.locator('.mission-banner')).toContainText('rug');
  await page.getByTestId('spelling-input').press('r'); await page.clock.fastForward(15001); await expect(page.getByRole('button', { name: 'Try this word again', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Try this word again', exact: true }).click(); await expect(page.getByTestId('spelling-input')).toHaveJSProperty('readOnly', false);
  await page.getByTestId('spelling-input').pressSequentially('ug'); await expect(page.getByLabel('1 Adventure Stars this mission', { exact: true })).toBeVisible(); await finishSpelling(page);
  const saved = await spellingSave(page); expect(saved.events.map(event => event.outcome)).toEqual(['timed_out', 'modeled_completion']); expect(saved.events.every(event => event.subject === 'spelling' && !event.firstChoice)).toBe(true);
});

test('failed spelling reward writes pause input and retry without losing or doubling the star', async ({ page }) => {
  await page.clock.install(); await seedSpelling(page); await launchSpelling(page);
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put; let once = true;
    IDBObjectStore.prototype.put = function (value: any, key?: IDBValidKey) { if (this.name === 'inventory' && once) { once = false; throw new Error('Simulated spelling save failure'); } return put.call(this, value, key); };
  });
  await page.getByTestId('spelling-input').pressSequentially('rug'); await expect(page.getByRole('button', { name: 'Retry saving', exact: true })).toBeVisible();
  await page.clock.fastForward(60000); await expect(page.getByTestId('spelling-input')).toHaveValue('rug'); await expect(page.getByTestId('spelling-input')).toHaveJSProperty('readOnly', true);
  const failed = await spellingSave(page); expect(failed.grants).toHaveLength(0); expect(failed.events).toHaveLength(0);
  await page.getByRole('button', { name: 'Retry saving', exact: true }).click(); await expect(page.getByLabel('1 Adventure Stars this mission', { exact: true })).toBeVisible();
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'burst'); await expect(page.getByTestId('mission-flight')).toBeFocused(); await finishSpelling(page);
  const saved = await spellingSave(page); expect(saved.events).toHaveLength(1); expect(saved.grants).toHaveLength(1); expect(saved.inventory.lifetimeStars).toBe(1);
});

test('mixed missions return to flight between spelling questions and reset each spelling input', async ({ page }) => {
  test.setTimeout(60000); await seedSpelling(page, { mixed: true, composition: [{ subject: 'spelling', questions: 1 }, { subject: 'math', questions: 1 }, { subject: 'spelling', questions: 1 }] }); await launchSpelling(page, true);
  await page.getByTestId('spelling-input').pressSequentially('rug'); await expect(page.getByTestId('word-mission')).toHaveAttribute('data-subject', 'math', { timeout: 10000 });
  await expect(page.getByTestId('spelling-panel')).toHaveCount(0); await expect(page.getByTestId('mission-flight')).toBeFocused();
  const equation = await page.locator('.mission-banner strong').innerText(), [a, b] = equation.match(/\d+/g)!.map(Number), answer = equation.includes('+') ? a + b : a - b;
  await page.getByTestId('answer-pod').getByText(String(answer), { exact: true }).click(); await expect(page.getByTestId('word-mission')).toHaveAttribute('data-subject', 'spelling', { timeout: 10000 });
  const input = page.getByTestId('spelling-input'); await expect(input).toHaveValue(''); await expect(input).toHaveJSProperty('readOnly', false); await expect(input).toBeFocused();
  await input.pressSequentially('rug'); await expect(page.getByTestId('word-mission')).toHaveAttribute('data-phase', 'burst'); await finishSpelling(page);
  const saved = await spellingSave(page); expect(saved.events.map(event => event.subject)).toEqual(['spelling', 'math', 'spelling']); expect(saved.grants).toHaveLength(3); expect(saved.sessions[0].completedPromptCount).toBe(3);
});

test('finishing an incomplete spelling saves its prefix without learning credit', async ({ page }) => {
  await seedSpelling(page); await launchSpelling(page); await page.getByTestId('spelling-input').press('r'); await finishSpelling(page);
  const saved = await spellingSave(page); expect(saved.grants).toHaveLength(0); expect(saved.events[0]).toMatchObject({ subject: 'spelling', outcome: 'user_skipped', firstChoice: false, spelling: { correctPrefix: 'r', mistakes: 0, timeouts: 0 } });
});

test('long spelling words keep readable letter slots and input on desktop and touch', async ({ page }, testInfo) => {
  await seedSpelling(page, { word: 'watermelons' }); await launchSpelling(page); await page.getByTestId('spelling-input').pressSequentially('water');
  const panel = page.getByTestId('spelling-panel'); await expect(panel.locator('.spelling-letters span')).toHaveCount(11); await expect(panel.locator('.spelling-letters .filled')).toHaveCount(5);
  const metrics = await panel.evaluate(element => ({ width: element.clientWidth, scroll: element.scrollWidth, input: Number.parseFloat(getComputedStyle(element.querySelector('input')!).fontSize) }));
  expect(metrics.scroll).toBeLessThanOrEqual(metrics.width + 1); expect(metrics.input).toBeGreaterThanOrEqual(24);
  await page.screenshot({ path: testInfo.outputPath('spelling-keyboard.png'), fullPage: true }); await finishSpelling(page);
});
