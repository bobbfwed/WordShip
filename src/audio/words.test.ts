import { afterEach, describe, expect, it, vi } from 'vitest';
import starter from '../../starter-content.json';
import { newProfile, type Word } from '../storage/repository';
import { audioEligible, WordAudio } from './words';

const local = { voiceURI: 'chosen-local', localService: true, lang: 'en-US' } as SpeechSynthesisVoice;
const remote = { voiceURI: 'chosen-remote', localService: false, lang: 'en-US' } as SpeechSynthesisVoice;
const word = { ...starter.words[0], priority: 'normal', createdAt: '', introducedDate: '',
  audioRef: 'bundled-word-class', audioStatus: 'approved_recording' } as Word;
afterEach(() => vi.unstubAllGlobals());

describe('global game voice', () => {
  it('uses a selected voice for already-reviewed words regardless of clip or previous voice', () => {
    const profile = { ...newProfile(), voiceURI: local.voiceURI };
    expect(audioEligible(word, [], profile, [local])).toBe(true);
    expect(audioEligible({ ...word, audioStatus: 'approved_tts:previous-voice' }, [], profile, [local])).toBe(true);
    expect(audioEligible({ ...word, audioStatus: 'unreviewed' }, [], profile, [local])).toBe(false);
  });

  it('blocks unavailable or unconsented voices even when an approved recording exists', () => {
    const profile = { ...newProfile(), voiceURI: remote.voiceURI };
    expect(audioEligible(word, [], profile, [remote])).toBe(false);
    expect(audioEligible(word, [], { ...profile, remoteVoiceConsent: true }, [remote])).toBe(true);
    expect(audioEligible(word, [], profile, [])).toBe(false);
    expect(audioEligible(word, [], newProfile(), [])).toBe(true);
  });

  it('speaks prompts, correction, models and confirmations with the chosen voice instead of clips', async () => {
    vi.stubGlobal('AudioContext', class { resume = async () => {}; close = async () => {}; });
    vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
    const utterances: SpeechSynthesisUtterance[] = [];
    const synth = { cancel() {}, speak(utterance: SpeechSynthesisUtterance) {
      utterances.push(utterance); queueMicrotask(() => utterance.onend?.({} as SpeechSynthesisEvent));
    } };
    vi.stubGlobal('window', { speechSynthesis: synth }); vi.stubGlobal('speechSynthesis', synth);
    const fetchClip = vi.fn(); vi.stubGlobal('fetch', fetchClip);
    const audio = new WordAudio({ ...newProfile(), voiceURI: local.voiceURI }, [local], []);
    await audio.prepare([word]);
    for (const mode of ['prompt', 'correction', 'model', 'confirmation'] as const) await audio.play(word, mode);
    expect(utterances.map(utterance => utterance.text)).toEqual(['Find class.', "Let's try that one again. Find class.", 'class', 'class']);
    expect(utterances.every(utterance => utterance.voice === local)).toBe(true);
    expect(fetchClip).not.toHaveBeenCalled();
    audio.dispose();
  });
});
