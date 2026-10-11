import { afterEach, describe, expect, it, vi } from 'vitest';
import { AudioPreview } from './preview';

afterEach(() => { vi.unstubAllGlobals(); });

function mockSpeech() {
  const utterances: SpeechSynthesisUtterance[] = [];
  const speech = { cancel: vi.fn(), getVoices: () => [], speak: (utterance: SpeechSynthesisUtterance) => utterances.push(utterance) };
  vi.stubGlobal('window', { speechSynthesis: speech });
  vi.stubGlobal('speechSynthesis', speech);
  vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
  return utterances;
}

describe('audio preview safety', () => {
  it('requires consent before sending a word to a remote device voice', async () => {
    const utterances = mockSpeech();
    const audio = new AudioPreview();
    await expect(audio.speak({ localService: false } as SpeechSynthesisVoice, false)).rejects.toThrow('consent');
    expect(utterances).toHaveLength(0);
  });

  it('allows a local device voice without remote consent', async () => {
    const utterances = mockSpeech();
    const audio = new AudioPreview();
    const completion = audio.speak({ localService: true, lang: 'en-US' } as SpeechSynthesisVoice, false);
    expect(utterances[0].text).toBe('class');
    utterances[0].onend?.({} as SpeechSynthesisEvent);
    await expect(completion).resolves.toBeUndefined();
  });

  it('rejects interrupted speech and ignores an old completion callback', async () => {
    const utterances = mockSpeech();
    const audio = new AudioPreview();
    const first = audio.speak({ localService: true } as SpeechSynthesisVoice, false);
    const rejection = expect(first).rejects.toThrow('interrupted');
    const second = audio.speak({ localService: true } as SpeechSynthesisVoice, false);
    let completed = false;
    void second.then(() => { completed = true; });
    utterances[0].onend?.({} as SpeechSynthesisEvent);
    await rejection;
    expect(completed).toBe(false);
    utterances[1].onend?.({} as SpeechSynthesisEvent);
    await second;
  });
});
