// Collects the titles and labels that page speech reads on the child screens,
// and saves them as the "ui" group of phrases.json for generate.mjs.
//
//   node harvest-ui.mjs           start a private dev server, visit each child screen, update phrases.json
//   node harvest-ui.mjs --print   only print what was found
//
// Labels with digits, or longer than 160 characters, are left to the device
// voice: they change with play (counts, stars) or are rarely heard.
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { speechKey } from './phonemes.mjs';

const here = path => fileURLToPath(new URL(path, import.meta.url));
const ROOT = here('../../'), PORT = 4180, BASE = `http://127.0.0.1:${PORT}`;

// Titles the game passes to page speech directly (src/app/App.tsx, src/game/MissionView.tsx).
const TITLES = ['WordShip hangar', 'Activities', 'Collection', 'App', 'Flight Check', 'Salvage Run', 'Build your ship',
  'Ready to collect?', 'Word mission', 'Spelling mission', 'Mission', 'Nice collecting!', 'Nice collecting', 'Mission complete', 'Pause', 'Resume'];

// Mirrors labelFor() and pick() in src/audio/PageSpeech.tsx.
function collectLabels() {
  const ignore = '[data-speech-ignore], [data-pod-id], .answer-pod';
  const selector = 'button, a, label, summary, input, select, textarea, [data-speech], h1, h2, h3, p, li, img, strong, em, span, small, kbd, [aria-label]:not(.mission-canvas):not(.page-speech)';
  const labelFor = element => {
    const explicit = element.getAttribute('data-speech') || element.getAttribute('aria-label');
    if (explicit) return explicit;
    if (element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement)
      return Array.from(element.labels ?? []).map(label => label.textContent).join(' ');
    if (element instanceof HTMLImageElement) return element.alt;
    const copy = element.cloneNode(true);
    copy.querySelectorAll('[aria-hidden="true"], input, select, textarea').forEach(child => child.remove());
    return copy.textContent ?? '';
  };
  return [...document.querySelectorAll(selector)]
    .filter(element => !element.closest(ignore) && (element.matches('button, a, label, summary, input, select, textarea') || !element.closest('[aria-hidden="true"]')))
    .map(element => labelFor(element).replace(/\s+/g, ' ').trim().slice(0, 500)).filter(Boolean);
}

async function visit(page, found) {
  await page.waitForTimeout(600);
  for (const text of await page.evaluate(collectLabels)) found.add(text);
}

async function harvest() {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 412, height: 732 } });
  const found = new Set();
  try {
    const hangar = async () => { await page.goto(BASE); await page.getByText('Local save loaded', { exact: true }).waitFor(); };
    await hangar();
    await visit(page, found);
    for (const name of ['Build your ship', 'More activities', 'Play mission', /collection/i, 'App settings']) {
      await hangar();
      const button = page.getByRole('button', typeof name === 'string' ? { name, exact: true } : { name }).first();
      if (!await button.count()) { console.warn(`No hangar button ${name}`); continue; }
      await button.click();
      await visit(page, found);
    }
  } finally { await browser.close(); }
  return found;
}

async function withServer(run) {
  const server = spawn(`npx vite --host 127.0.0.1 --port ${PORT} --strictPort`, { cwd: ROOT, shell: true });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('The dev server did not start.')), 60000);
    server.stdout.on('data', chunk => { if (String(chunk).includes(String(PORT))) { clearTimeout(timer); resolve(); } });
    server.on('exit', code => reject(new Error(`The dev server exited (${code}).`)));
  });
  try { return await run(); }
  finally {
    // On Windows the shell wrapper does not forward signals; end the whole tree.
    if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(server.pid), '/T', '/F']);
    else server.kill();
  }
}

const labels = await withServer(harvest);
const ui = [...new Map([...TITLES, ...labels]
  .filter(text => !/[\d→⋮]/.test(text) && text.length <= 160 && /[a-z]/i.test(text))
  // All-capital labels are styled text; say them as words, not letters.
  .map(text => text === text.toUpperCase() ? text.toLowerCase().replace(/(^|\s)\S/g, letter => letter.toUpperCase()) : text)
  .map(text => [speechKey(text), text])).values()].sort((a, b) => a.localeCompare(b));
if (process.argv.includes('--print')) console.log(ui.join('\n'));
else {
  const path = here('./phrases.json'), phrases = JSON.parse(readFileSync(path, 'utf8'));
  phrases.groups.ui = ui;
  writeFileSync(path, `${JSON.stringify(phrases, null, 2)}\n`);
  console.log(`${ui.length} screen labels saved to phrases.json`);
}
