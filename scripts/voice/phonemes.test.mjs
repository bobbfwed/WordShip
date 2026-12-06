import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { libraryWords, toKokoro, wordId } from './phonemes.mjs';

test('ch and j become the single symbols Kokoro was trained on', () => {
  assert.equal(toKokoro('tʃˈɪp'), 'ʧˈɪp');
  assert.equal(toKokoro('ʃˈɪp'), 'ʃˈɪp');
  assert.equal(toKokoro('dʒˈʌmp'), 'ʤˈʌmp');
  assert.equal(toKokoro('tʃˈɜːtʃ'), 'ʧˈɜɹʧ');
});

test('vowel glides, r-colored vowels, flaps and length marks follow Kokoro spelling', () => {
  assert.equal(toKokoro('mˈeɪk'), 'mˈAk');
  assert.equal(toKokoro('lˈaɪk'), 'lˈIk');
  assert.equal(toKokoro('ɡˈoʊ'), 'ɡˈO');
  assert.equal(toKokoro('bˈɔɪ'), 'bˈY');
  assert.equal(toKokoro('kˈaʊ'), 'kˈW');
  assert.equal(toKokoro('wˈɔːɾɚ'), 'wˈɔTəɹ');
  assert.equal(toKokoro('bˈɜːd'), 'bˈɜɹd');
  assert.equal(toKokoro('tʃˈiːz'), 'ʧˈiz');
});

test('word ids are file-safe and unique across the bundled library', () => {
  assert.equal(wordId("don't"), 'don_t');
  assert.equal(wordId('I'), 'i');
  const { lists } = JSON.parse(readFileSync(new URL('./words.json', import.meta.url), 'utf8'));
  const words = libraryWords(lists);
  assert.equal(new Set(words.map(word => word.id)).size, words.length);
  for (const word of words) assert.match(word.id, /^[a-z0-9_-]+$/);
  assert.ok(words.length > 1000);
});

test('speech keys ignore case, curly apostrophes, spacing and closing punctuation', async () => {
  const { speechKey } = await import('./phonemes.mjs');
  assert.equal(speechKey('  Let’s   try that one again. '), "let's try that one again");
  assert.equal(speechKey('What is two plus three?'), 'what is two plus three');
  assert.equal(speechKey('Find'), 'find');
});

test('phrases skip library words, repeat sentences and get unique file-safe ids', async () => {
  const { libraryPhrases, mathPhrases } = await import('./phonemes.mjs');
  const phrases = libraryPhrases({ mission: ['Find', "Let's learn.", "let's learn", 'Listen to the sound.'], math: mathPhrases() }, [{ text: 'find' }]);
  assert.deepEqual(phrases.slice(0, 2).map(p => p.text), ["Let's learn.", 'Listen to the sound.']);
  assert.equal(phrases.length, 2 + 66 * 2 + 66 * 2);
  assert.equal(new Set(phrases.map(p => p.id)).size, phrases.length);
  for (const phrase of phrases) assert.match(phrase.id, /^[a-z0-9-]+$/);
  assert.ok(phrases.some(p => p.text === 'What is seven minus three?'));
  assert.ok(phrases.some(p => p.text === 'Four plus six equals ten.'));
});
