// Generates WordShip's bundled voice library with Kokoro (voice: Bella).
//
//   node generate.mjs                    generate clips that are missing or whose pronunciation changed
//   node generate.mjs --force            regenerate every clip
//   node generate.mjs --only chip,ship   regenerate only these words or phrases (by id or text)
//   node generate.mjs --index            only rebuild the game's lookup index from the manifest
//   node generate.mjs --phonemes read live   print pronunciations without generating audio
//
// Word clips go to public/assets/voice/bella/words/, fixed sentences (phrases.json
// and every math sentence) to public/assets/voice/bella/phrases/. The full
// manifest with review decisions is src/audio/voice-library.json; the game
// imports only src/audio/voice-index.json, which leaves out flagged clips.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { libraryPhrases, libraryWords, mathPhrases, speechKey } from './phonemes.mjs';
import { MODEL, VOICE, phonemesFor, render, sha256 } from './voice.mjs';

const here = path => fileURLToPath(new URL(path, import.meta.url));
export const ROOT = here('../../');
export const VOICE_DIR = 'assets/voice/bella';
export const CLIP_DIR = `${VOICE_DIR}/words`;
export const PHRASE_DIR = `${VOICE_DIR}/phrases`;
export const MANIFEST = `${ROOT}src/audio/voice-library.json`;
export const INDEX = `${ROOT}src/audio/voice-index.json`;
export const readJson = (path, fallback) => existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : fallback;
export const loadOverrides = () => readJson(here('./pronunciations.json'), { words: {} }).words;

export function loadManifest() {
  const manifest = readJson(MANIFEST, { voice: VOICE, model: MODEL, license: 'Kokoro-82M is Apache-2.0', words: [] });
  manifest.phrases ??= [];
  return manifest;
}

/** Every clip in the manifest, words first. */
export const allEntries = manifest => [...manifest.words, ...manifest.phrases];

// The game's lookup: speech key -> clip path below VOICE_DIR, without flagged clips.
export function buildIndex(manifest) {
  const clips = {};
  for (const entry of allEntries(manifest)) {
    if (entry.review?.status === 'flagged') continue;
    clips[speechKey(entry.text)] ??= entry.path.slice(`/${VOICE_DIR}/`.length, -'.mp3'.length);
  }
  const version = sha256(allEntries(manifest).map(entry => `${entry.path}:${entry.sha256}`).join('\n')).slice(0, 12);
  return { voice: manifest.voice, version, base: `/${VOICE_DIR}/`, clips };
}

export function writeManifest(manifest) {
  writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
  writeFileSync(INDEX, `${JSON.stringify(buildIndex(manifest))}\n`);
}

// Renders one word or phrase to its clip file and returns its manifest entry.
export async function renderWord(item, phonemes, dir = item.category?.startsWith('phrase') ? PHRASE_DIR : CLIP_DIR) {
  const clip = await render(phonemes);
  mkdirSync(`${ROOT}public/${dir}`, { recursive: true });
  writeFileSync(`${ROOT}public/${dir}/${item.id}.mp3`, clip.mp3);
  return { id: item.id, text: item.text, category: item.category, phonemes, path: `/${dir}/${item.id}.mp3`, sha256: clip.sha256, durationMs: clip.durationMs };
}

export function sourceItems() {
  const words = libraryWords(readJson(here('./words.json')).lists);
  const groups = { ...readJson(here('./phrases.json'), { groups: {} }).groups, math: mathPhrases() };
  return { words, phrases: libraryPhrases(groups, words) };
}

async function build(items, previous, dir, { force, only, overrides }, progress) {
  const entries = [];
  for (const item of items) {
    const phonemes = await phonemesFor(item.text, overrides), old = previous.get(`/${dir}/${item.id}.mp3`);
    const file = `${ROOT}public/${dir}/${item.id}.mp3`;
    const current = old && old.phonemes === phonemes && existsSync(file) && sha256(readFileSync(file)) === old.sha256;
    const wanted = force || !current || (only && (only.has(item.id) || only.has(item.text)));
    if (!wanted) { entries.push({ ...old, text: item.text, category: item.category }); continue; }
    entries.push(await renderWord(item, phonemes, dir));
    progress();
  }
  return entries;
}

async function main(args) {
  const overrides = loadOverrides();
  if (args[0] === '--phonemes') {
    for (const text of args.slice(1)) console.log(text.padEnd(12), await phonemesFor(text, overrides));
    return;
  }
  const manifest = loadManifest();
  if (args.includes('--index')) { writeManifest(manifest); console.log(`index: ${Object.keys(buildIndex(manifest).clips).length} clips`); return; }
  const options = { force: args.includes('--force'), overrides,
    only: args.includes('--only') ? new Set(args[args.indexOf('--only') + 1].split(',')) : null };
  const previous = new Map(allEntries(manifest).map(entry => [entry.path, entry]));
  const { words, phrases } = sourceItems();
  let made = 0;
  const progress = () => { if (++made % 50 === 0) console.log(`${made} clips generated`); };
  const wordEntries = await build(words, previous, CLIP_DIR, options, progress);
  const phraseEntries = await build(phrases, previous, PHRASE_DIR, options, progress);
  writeManifest({ voice: VOICE, model: MODEL, license: 'Kokoro-82M is Apache-2.0', words: wordEntries, phrases: phraseEntries });
  // Remove clips for words or phrases that are no longer in the lists.
  const kept = new Set([...wordEntries, ...phraseEntries].map(entry => entry.path));
  let removed = 0;
  for (const dir of [CLIP_DIR, PHRASE_DIR]) for (const name of readdirSync(`${ROOT}public/${dir}`))
    if (name.endsWith('.mp3') && !kept.has(`/${dir}/${name}`)) { rmSync(`${ROOT}public/${dir}/${name}`); removed++; }
  console.log(`done: ${wordEntries.length} words, ${phraseEntries.length} phrases, ${made} generated, ${removed} unused clips removed`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main(process.argv.slice(2));
