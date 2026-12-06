// Local review tool for the bundled voice library.
//
//   node review-server.mjs          open http://127.0.0.1:4400 on this computer
//   node review-server.mjs --lan    also reachable from a phone on the same trusted network
//
// Decisions are saved in src/audio/voice-library.json ("review" on each clip);
// flagged clips drop out of the game's index until they are fixed and approved.
// A regenerated clip saves its corrected pronunciation in pronunciations.json
// and goes back to "to review".
import http from 'node:http';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import { phonemesFor } from './voice.mjs';
import { ROOT, allEntries, loadManifest, renderWord, writeManifest } from './generate.mjs';

const here = path => fileURLToPath(new URL(path, import.meta.url));
const lan = process.argv.includes('--lan'), port = 4400;
const page = () => readFileSync(here('./review.html'));
const overridesPath = here('./pronunciations.json');
const CLIP = /^\/assets\/voice\/bella\/(words|phrases)\/[a-z0-9_-]+\.mp3$/;

const send = (res, status, body, type = 'application/json') => {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(type === 'application/json' ? JSON.stringify(body) : body);
};
const body = req => new Promise((resolve, reject) => {
  let data = ''; req.on('data', chunk => { data += chunk; if (data.length > 1e5) req.destroy(); });
  req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch (error) { reject(error); } });
});

// Words and phrases live in separate folders, so a clip is named by its path.
function find(manifest, path) {
  for (const list of [manifest.words, manifest.phrases]) {
    const index = list.findIndex(entry => entry.path === path);
    if (index >= 0) return { list, index, entry: list[index] };
  }
  throw new Error(`Unknown clip ${path}`);
}

function saveReview(path, status, note) {
  const manifest = loadManifest(), { entry } = find(manifest, path);
  if (status === 'approved' || status === 'flagged') entry.review = { status, ...(note ? { note: String(note).slice(0, 300) } : {}) };
  else delete entry.review;
  writeManifest(manifest);
  return entry;
}

async function regenerate(path, sayLike) {
  const manifest = loadManifest(), { list, index, entry } = find(manifest, path);
  const spelling = String(sayLike || '').trim().slice(0, 120);
  if (!spelling) throw new Error('Type how it should sound.');
  const phonemes = await phonemesFor(spelling);
  list[index] = await renderWord(entry, phonemes);
  writeManifest(manifest);
  const overrides = JSON.parse(readFileSync(overridesPath, 'utf8'));
  overrides.words[entry.text] = { phonemes, why: `Said like "${spelling}" (set in the review tool).` };
  writeFileSync(overridesPath, `${JSON.stringify(overrides, null, 2)}\n`);
  return list[index];
}

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'GET' && url.pathname === '/') return send(res, 200, page(), 'text/html; charset=utf-8');
    if (req.method === 'GET' && url.pathname === '/api/words') return send(res, 200, allEntries(loadManifest()));
    if (req.method === 'GET' && url.pathname.startsWith('/assets/voice/')) {
      if (!CLIP.test(url.pathname)) return send(res, 400, { error: 'Bad clip name' });
      const file = `${ROOT}public${url.pathname}`;
      return existsSync(file) ? send(res, 200, readFileSync(file), 'audio/mpeg') : send(res, 404, { error: 'No clip' });
    }
    if (req.method === 'POST' && url.pathname === '/api/review') {
      const { path, status, note } = await body(req); return send(res, 200, saveReview(path, status, note));
    }
    if (req.method === 'POST' && url.pathname === '/api/regenerate') {
      const { path, sayLike } = await body(req); return send(res, 200, await regenerate(path, sayLike));
    }
    send(res, 404, { error: 'Not found' });
  } catch (error) { send(res, 400, { error: error.message }); }
}).listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(`Voice review: http://127.0.0.1:${port}`);
  if (lan) for (const nets of Object.values(networkInterfaces())) for (const net of nets ?? [])
    if (net.family === 'IPv4' && !net.internal) console.log(`On a phone on this network: http://${net.address}:${port}`);
});
