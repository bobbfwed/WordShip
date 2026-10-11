import { afterEach, describe, expect, it, vi } from 'vitest';
import { AudioPreview } from './preview';

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

function mockSpeech() {
  const utterances: SpeechSynthesisUtterance[] = [];
  const speech = { cancel: vi.fn(), getVoices: () => [], speak: (utterance: SpeechSynthesisUtterance) => utterances.push(utterance) };
  vi.stubGlobal('window', { speechSynthesis: speech });
  vi.stubGlobal('speechSynthesis', speech);
  vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
  return utterances;
}

describe('audio preview safety', () => {
  it('extends the speech deadline at the slower rate and resets to normal for later page speech', async () => {
    vi.useFakeTimers();
    const utterances = mockSpeech();
    const audio = new AudioPreview(), voice = { localService: true } as SpeechSynthesisVoice;
    const slowed = audio.speak(voice, false, 'Find class.', 1, .75);
    await vi.advanceTimersByTimeAsync(16000);
    expect(speechSynthesis.cancel).not.toHaveBeenCalled();
    expect(utterances[0].rate).toBe(.75);
    utterances[0].onend?.({} as SpeechSynthesisEvent); await slowed;
    const normal = audio.speak(voice, false, 'WordShip');
    expect(utterances[1].rate).toBe(1);
    utterances[1].onend?.({} as SpeechSynthesisEvent); await normal;
  });
  it('lets a paragraph finish beyond the short word-preview timeout', async () => {
    vi.useFakeTimers();
    const utterances = mockSpeech();
    const audio = new AudioPreview();
    const completion = audio.speak({ localService: true } as SpeechSynthesisVoice, false,
      'Fly your ship into the matching word pod, then hold steady to collect it. '.repeat(6));
    await vi.advanceTimersByTimeAsync(16000);
    expect(speechSynthesis.cancel).not.toHaveBeenCalled();
    utterances[0].onend?.({} as SpeechSynthesisEvent);
    await completion;
  });
  it('does not cancel another component speech when an idle reader is disabled', async () => {
    const utterances = mockSpeech();
    const wordAudio = new AudioPreview(), reader = new AudioPreview();
    const completion = wordAudio.speak({ localService: true } as SpeechSynthesisVoice, false, 'Find class.');
    reader.cancel();
    expect(speechSynthesis.cancel).not.toHaveBeenCalled();
    expect(reader.otherAudioActive).toBe(true);
    utterances[0].onend?.({} as SpeechSynthesisEvent);
    await completion;
    expect(reader.otherAudioActive).toBe(false);
  });

  it('hands speech ownership to a new narrator and rejects the interrupted request', async () => {
    const utterances = mockSpeech();
    const reader = new AudioPreview(), wordAudio = new AudioPreview();
    const title = reader.speak({ localService: true } as SpeechSynthesisVoice, false, 'Word mission');
    const interrupted = expect(title).rejects.toThrow('interrupted');
    const word = wordAudio.speak({ localService: true } as SpeechSynthesisVoice, false, 'Find class.');
    await interrupted;
    reader.cancel();
    expect(speechSynthesis.cancel).toHaveBeenCalledTimes(1);
    utterances[1].onend?.({} as SpeechSynthesisEvent);
    await word;
  });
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
