import { existsSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { mathFacts } from '../learning/challenges';
import { SOUND_CUES, clipFor, libraryPlan, mathSpeech, missionClips, speechKey, voiceLibrary, wordCues } from './voiceLibrary';
import starter from '../../starter-content.json';

describe('narrator voice library', () => {
  it('matches text regardless of case, curly apostrophes, spacing and closing punctuation', () => {
    expect(speechKey('  Let’s   try that one again. ')).toBe("let's try that one again");
    expect(clipFor('Class')).toBe('/assets/voice/bella/words/class.mp3');
    expect(clipFor("Let's learn.")).toBe(clipFor('let’s learn'));
    expect(clipFor('zorp')).toBeUndefined();
  });

  it('says whole sentences, or sentence by sentence, and gives up when any part is missing', () => {
    expect(libraryPlan('Find')).toEqual([clipFor('Find')]);
    expect(libraryPlan("Let's learn. class.")).toEqual([clipFor("Let's learn."), clipFor('class')]);
    expect(libraryPlan("Let's learn. zorp.")).toBeUndefined();
    expect(libraryPlan('Find zorp')).toBeUndefined();
    expect(libraryPlan('Find, class!')).toEqual([clipFor('Find'), clipFor('class')]);
    expect(libraryPlan('Find, zorp!')).toBeUndefined();
  });

  it('has a clip for every starter word, mission cue, sound cue and math sentence', () => {
    for (const word of starter.words) expect(clipFor(word.displayText), word.displayText).toBeDefined();
    for (const mode of ['prompt', 'correction', 'model'] as const) for (const spelling of [false, true])
      for (const cue of wordCues(mode, spelling)) expect(clipFor(cue), cue).toBeDefined();
    for (const cue of Object.values(SOUND_CUES)) expect(clipFor(cue), cue).toBeDefined();
    for (const operation of ['addition', 'subtraction'] as const) for (const fact of mathFacts(10, operation))
      for (const mode of ['prompt', 'correction', 'model', 'confirmation'] as const)
        for (const text of mathSpeech(fact, mode)) expect(clipFor(text), text).toBeDefined();
    expect(mathSpeech({ a: 7, b: 3, answer: 4, operation: 'subtraction' }, 'prompt')).toEqual(['Math.', 'What is seven minus three?']);
    expect(mathSpeech({ a: 4, b: 6, answer: 10, operation: 'addition' }, 'model')).toEqual(["Let's learn.", 'Four plus six equals ten.']);
    expect(missionClips(true).length).toBeGreaterThan(missionClips(false).length);
  });

  it('points every index entry at a non-empty bundled MP3', () => {
    const files = Object.values(voiceLibrary.clips);
    expect(files.length).toBeGreaterThan(1500);
    for (const file of files) {
      const path = `public${voiceLibrary.base}${file}.mp3`;
      expect(existsSync(path), path).toBe(true);
      expect(statSync(path).size, path).toBeGreaterThan(500);
    }
  });
});
