// Converts espeak-ng (American English) phonemes into the symbols Kokoro-82M
// was trained on. kokoro-js passes espeak output straight through, so "ch"
// arrives as t+ʃ and the model says something close to "sh": "chip" and
// "ship" sounded the same. Kokoro's own text tools (misaki) map espeak output
// this way; the order matters, because longer sequences must be replaced first.
const RULES = [
  [/ʔˌn̩|ʔn̩|ʔn/g, 'tᵊn'], [/ʔ/g, 't'],
  [/aɪ/g, 'I'], [/aʊ/g, 'W'], [/eɪ/g, 'A'], [/ɔɪ/g, 'Y'], [/oʊ/g, 'O'],
  [/dʒ/g, 'ʤ'], [/tʃ/g, 'ʧ'],
  [/əl/g, 'ᵊl'], [/ɚ/g, 'əɹ'], [/ɜːɹ/g, 'ɜɹ'], [/ɜː/g, 'ɜɹ'], [/ɪə/g, 'iə'],
  [/r/g, 'ɹ'], [/x|ç/g, 'k'], [/ɐ/g, 'ə'], [/ɬ/g, 'l'], [/ʲ/g, ''], [/e/g, 'A'],
  [/ɾ/g, 'T'], [/ː/g, ''], [/̃/g, ''],
];

export function toKokoro(espeak) {
  return RULES.reduce((text, [pattern, replacement]) => text.replace(pattern, replacement), espeak).trim();
}

// File-safe id for a word: lowercase, apostrophes become underscores.
export function wordId(word) {
  return word.toLowerCase().replace(/['’]/g, '_').replace(/[^a-z0-9_]/g, '-');
}

// Unique words in list order; the first list that names a word is its category.
export function libraryWords(lists) {
  const seen = new Map();
  for (const list of lists) for (const text of list.words) {
    const id = wordId(text);
    if (!seen.has(id)) seen.set(id, { id, text, category: list.id });
  }
  return [...seen.values()];
}

// The lookup key shared with the game (src/audio/voiceLibrary.ts must match):
// case, curly apostrophes, spacing and closing punctuation do not matter.
export function speechKey(text) {
  return String(text).normalize('NFKC').replace(/[‘’]/g, "'").toLowerCase().replace(/\s+/g, ' ').trim().replace(/[.!?]+$/, '').trim();
}

// File-safe phrase id from its words, with a short hash when long or clashing.
export function phraseId(text, taken = new Set()) {
  const slug = speechKey(text).replace(/'/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'phrase';
  let id = slug.slice(0, 48).replace(/-$/, '');
  if (id !== slug || taken.has(id)) {
    let hash = 0; for (const char of speechKey(text)) hash = (hash * 31 + char.codePointAt(0)) >>> 0;
    id = `${id}-${hash.toString(36)}`;
  }
  taken.add(id);
  return id;
}

export const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

// Every math sentence the game can say (facts stay within 0 to 10), in the
// same wording as src/audio/voiceLibrary.ts mathSpeech().
export function mathPhrases(max = 10) {
  const out = [];
  for (const operation of ['plus', 'minus']) for (let a = 0; a <= max; a++) for (let b = 0; b <= max; b++) {
    const answer = operation === 'plus' ? a + b : a - b;
    if (answer < 0 || answer > max) continue;
    const [x, y, z] = [a, b, answer].map(n => NUMBER_WORDS[n]);
    out.push(`What is ${x} ${operation} ${y}?`, `${x[0].toUpperCase()}${x.slice(1)} ${operation} ${y} equals ${z}.`);
  }
  return out;
}

// Fixed sentences grouped by where they are said, de-duplicated against the
// word library (a phrase that is also a word uses the word's clip).
export function libraryPhrases(groups, words = []) {
  const wordKeys = new Set(words.map(word => speechKey(word.text))), seen = new Set(), taken = new Set(), out = [];
  for (const [group, texts] of Object.entries(groups)) for (const text of texts) {
    const key = speechKey(text);
    if (!key || wordKeys.has(key) || seen.has(key)) continue;
    seen.add(key); out.push({ id: phraseId(text, taken), text, category: `phrase: ${group}` });
  }
  return out;
}
