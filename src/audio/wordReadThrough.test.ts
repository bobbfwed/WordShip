import { describe, expect, it, vi } from 'vitest';
import { WordReadThrough, type ReadThroughProgress } from './wordReadThrough';

const voice = { voiceURI: 'local', localService: true, lang: 'en-US' } as SpeechSynthesisVoice;
function controlledAudio() {
  let finish: () => void = () => {};
  let fail: (error: Error) => void = () => {};
  return {
    speak: vi.fn(() => new Promise<void>((resolve, reject) => { finish = resolve; fail = reject; })),
    cancel: vi.fn(() => fail(new Error('interrupted'))),
    finish: () => finish(), fail: () => fail(new Error('Voice unavailable')),
  };
}

describe('added-word read-through', () => {
  it('waits for each word to finish and reports the current word and final count', async () => {
    const audio = controlledAudio(), reader = new WordReadThrough(audio);
    const progress: ReadThroughProgress[] = [];
    const reading = reader.read(['car', 'bat'], voice, false, value => progress.push(value));
    expect(audio.speak.mock.calls).toHaveLength(1);
    expect(progress.at(-1)).toMatchObject({ word: 'car', completed: 0, total: 2 });
    audio.finish(); await Promise.resolve();
    expect(audio.speak.mock.calls).toHaveLength(2);
    expect(progress.at(-1)).toMatchObject({ word: 'bat', completed: 1, total: 2 });
    audio.finish(); await reading;
    expect(progress.at(-1)).toMatchObject({ phase: 'complete', completed: 2 });
  });

  it('stops without starting the next word or reporting a false completion', async () => {
    const audio = controlledAudio(), reader = new WordReadThrough(audio), update = vi.fn();
    const reading = reader.read(['car', 'bat'], voice, false, update);
    reader.cancel(); await reading;
    expect(audio.speak).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('replacing a sequence ignores its cancelled completion and reads only the new list', async () => {
    const audio = controlledAudio(), reader = new WordReadThrough(audio), oldUpdate = vi.fn(), update = vi.fn();
    const first = reader.read(['car', 'bat'], voice, false, oldUpdate);
    const second = reader.read(['orbit'], voice, false, update);
    await first;
    expect(audio.speak).toHaveBeenCalledTimes(2);
    expect(oldUpdate).toHaveBeenCalledTimes(1);
    audio.finish(); await second;
    expect(update.mock.lastCall?.[0]).toMatchObject({ phase: 'complete', total: 1 });
  });

  it('reports an interrupted or failed word instead of skipping it or claiming success', async () => {
    const audio = controlledAudio(), reader = new WordReadThrough(audio), update = vi.fn();
    const reading = reader.read(['car', 'bat'], voice, false, update);
    audio.fail(); await reading;
    expect(audio.speak).toHaveBeenCalledTimes(1);
    expect(update.mock.lastCall?.[0]).toMatchObject({ phase: 'error', completed: 0, word: 'car', error: 'Voice unavailable' });
  });
});
