import { afterEach, describe, expect, it, vi } from 'vitest';
import starter from '../../starter-content.json';
import { newProfile, type Word } from '../storage/repository';
import { audioEligible, isWordPronunciationApproved, WordAudio } from './words';

const local = { voiceURI: 'chosen-local', localService: true, lang: 'en-US' } as SpeechSynthesisVoice;
const remote = { voiceURI: 'chosen-remote', localService: false, lang: 'en-US' } as SpeechSynthesisVoice;
const word = { ...starter.words[0], priority: 'normal', createdAt: '', introducedDate: '',
  audioRef: 'bundled-word-class', audioStatus: 'approved_recording' } as Word;
afterEach(() => vi.unstubAllGlobals());

describe('global game voice', () => {
  it('speaks spelling through the reviewed selected voice, with prompt and supported playback rates', async () => {
    vi.stubGlobal('AudioContext', class { resume = async () => {}; close = async () => {}; });
    vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
    const utterances: SpeechSynthesisUtterance[] = [];
    const synth = { cancel() {}, speak(utterance: SpeechSynthesisUtterance) { utterances.push(utterance); queueMicrotask(() => utterance.onend?.({} as SpeechSynthesisEvent)); } };
    vi.stubGlobal('window', { speechSynthesis: synth }); vi.stubGlobal('speechSynthesis', synth);
    const fetchClip = vi.fn(); vi.stubGlobal('fetch', fetchClip);
    const audio = new WordAudio({ ...newProfile(), voiceURI: local.voiceURI }, [local], []);
    try {
      await audio.prepare([word], false);
      await audio.play({ ...word, subject: 'spelling' }, 'prompt', 1);
      await audio.play({ ...word, subject: 'spelling' }, 'prompt', .75);
      await audio.play({ ...word, subject: 'spelling' }, 'model', .75);
      expect(utterances.map(utterance => [utterance.text, utterance.rate])).toEqual([['Spell class.', 1], ['Spell class.', .75], ["Let's learn. class.", .75]]);
      expect(utterances.every(utterance => utterance.voice === local)).toBe(true); expect(fetchClip).not.toHaveBeenCalled();
    } finally { audio.dispose(); }
  });

  it('prepares recorded spelling without recognition cues and reuses the word bytes for pitch-preserving Replay', async () => {
    const blob = new Blob([new Uint8Array(20)], { type: 'audio/wav' }), sources: unknown[] = [], clips: HTMLAudioElement[] = [];
    vi.stubGlobal('AudioContext', class {
      state = 'running'; resume = async () => {}; close = async () => {}; decodeAudioData = async () => ({} as AudioBuffer);
      createGain = () => ({ gain: { value: 1 }, connect() {}, disconnect() {} });
      createBufferSource() { const source = { buffer: undefined as AudioBuffer | undefined, onended: undefined as (() => void) | undefined,
        connect() {}, disconnect() {}, stop() {}, start() { queueMicrotask(() => source.onended?.()); } }; sources.push(source); return source; }
    });
    vi.stubGlobal('Audio', class { constructor(public src: string) { clips.push(this as unknown as HTMLAudioElement); } onended?: () => void; pause() {}; play = async () => { queueMicrotask(() => this.onended?.()); }; });
    const fetchClip = vi.fn(async () => ({ ok: true, blob: async () => blob })); vi.stubGlobal('fetch', fetchClip);
    const audio = new WordAudio({ ...newProfile(), cuesReviewed: false }, [], []);
    try {
      await audio.prepare([word], false); expect(fetchClip).toHaveBeenCalledTimes(1);
      await audio.play({ ...word, subject: 'spelling' }, 'prompt', 1); expect(sources).toHaveLength(1);
      await audio.play({ ...word, subject: 'spelling' }, 'prompt', .75);
      expect(clips).toHaveLength(1); expect(clips[0]).toMatchObject({ playbackRate: .75, preservesPitch: true }); expect(fetchClip).toHaveBeenCalledTimes(1);
    } finally { audio.dispose(); }
  });

  it('plays an audible spelling-error tone while arcade audio is quiet and honors effects mute', () => {
    const tones: { frequency: { value: number }; start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }[] = [], volumes: number[] = [];
    vi.stubGlobal('AudioContext', class {
      state = 'running'; currentTime = 10; close = async () => {};
      createOscillator() { const oscillator = { frequency: { value: 0 }, type: '', connect() {}, disconnect() {}, start: vi.fn(), stop: vi.fn() }; tones.push(oscillator); return oscillator; }
      createGain = () => ({ gain: { setValueAtTime(value: number) { volumes.push(value); }, exponentialRampToValueAtTime() {} }, connect() {}, disconnect() {} });
    });
    const audio = new WordAudio({ ...newProfile(), effectsVolume: .4 }, [], []), muted = new WordAudio({ ...newProfile(), effectsVolume: 0 }, [], []);
    try {
      audio.setQuiet(true); audio.spellingError(); expect(tones).toHaveLength(1); expect(tones[0].frequency.value).toBe(180);
      expect(volumes).toEqual([.1]); expect(tones[0].stop).toHaveBeenCalledWith(10.14);
      muted.spellingError(); expect(tones).toHaveLength(1);
    } finally { audio.dispose(); muted.dispose(); }
  });

  it('preloads equipped combat WAVs and stops one-shot effects on cancel or idempotent dispose', async () => {
    const sources: { stop: ReturnType<typeof vi.fn>; onended?: () => void; connect(): void; disconnect(): void; start(): void }[] = [];
    const closes: ReturnType<typeof vi.fn>[] = [];
    vi.stubGlobal('AudioContext', class {
      state = 'running'; currentTime = 1; destination = {};
      decodeAudioData = async (bytes: ArrayBuffer) => { expect(bytes.byteLength).toBe(4); return {} as AudioBuffer; };
      close = vi.fn(async () => { closes.push(this.close); });
      createGain = () => ({ gain: { value: 1 }, connect() {}, disconnect() {} });
      createBufferSource() { const source = { stop: vi.fn(), onended: undefined as (() => void) | undefined, connect() {}, disconnect() {}, start() {} }; sources.push(source); return source; }
    });
    const fetchClip = vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(4) })); vi.stubGlobal('fetch', fetchClip);
    const audio = new WordAudio({ ...newProfile(), effectsVolume: .5 }, [], []);
    await audio.prepareCombat('weapon.hookcaster', 'pulse.gravity-well');
    expect(fetchClip).toHaveBeenCalledTimes(2);
    audio.setQuiet(false); audio.playCombat('weapon.hookcaster'); audio.playCombat('pulse.gravity-well');
    expect(sources).toHaveLength(2);
    audio.cancel(); expect(sources.every(source => source.stop.mock.calls.length === 1)).toBe(true);
    audio.dispose(); audio.dispose(); expect(closes).toHaveLength(1);
    const muted = new WordAudio({ ...newProfile(), effectsVolume: 0 }, [], []);
    await muted.prepareCombat('weapon.pulse-blaster', 'pulse.nova-burst');
    expect(fetchClip).toHaveBeenCalledTimes(2); muted.dispose();
  });

  it('uses a selected voice for already-reviewed words regardless of clip or previous voice', () => {
    const profile = { ...newProfile(), voiceURI: local.voiceURI };
    expect(audioEligible(word, [], profile, [local])).toBe(true);
    expect(audioEligible({ ...word, audioStatus: 'approved_tts:previous-voice' }, [], profile, [local])).toBe(true);
    expect(audioEligible({ ...word, audioStatus: 'needs_preview_or_approved_clip' }, [], profile, [local])).toBe(true);
    expect(isWordPronunciationApproved({ ...word, audioStatus: 'needs_review' })).toBe(false);
    expect(audioEligible({ ...word, audioStatus: 'needs_review' }, [], profile, [local])).toBe(false);
  });

  it('blocks unavailable or unconsented voices even when an approved recording exists', () => {
    const profile = { ...newProfile(), voiceURI: remote.voiceURI };
    expect(audioEligible(word, [], profile, [remote])).toBe(false);
    expect(audioEligible(word, [], { ...profile, remoteVoiceConsent: true }, [remote])).toBe(true);
    expect(audioEligible(word, [], profile, [])).toBe(false);
    expect(audioEligible(word, [], newProfile(), [])).toBe(true);
  });

  it('does not mark an empty uploaded recording ready for a recording-only profile', () => {
    const uploaded = { ...word, audioRef: 'empty-audio', audioStatus: 'approved_recording' };
    const assets = [{ id: 'empty-audio', wordId: word.id, transcript: word.normalizedText, approved: true, mimeType: 'audio/wav', hash: 'empty', blob: new Blob([], { type: 'audio/wav' }) }];
    expect(audioEligible(uploaded, assets, newProfile(), [])).toBe(false);
    expect(audioEligible({ ...uploaded, audioStatus: 'approved_tts:default' }, [], newProfile(), [])).toBe(false);
    const pending = { ...assets[0], blob: new Blob([new Uint8Array(20)], { type: 'audio/wav' }), approved: false };
    expect(audioEligible({ ...uploaded, audioStatus: 'approved_tts:default' }, [pending], newProfile(), [])).toBe(false);
  });

  it('blocks explicitly flagged pronunciations even when an approved recording is available in recording mode', () => {
    const profile = newProfile();
    expect(audioEligible({ ...word, audioStatus: 'needs_review' }, [], profile, [])).toBe(false);
    const uploaded = { ...word, audioRef: 'approved-audio', audioStatus: 'needs_review' };
    const assets = [{ id: 'approved-audio', wordId: word.id, transcript: word.normalizedText, approved: true, mimeType: 'audio/wav', hash: 'valid',
      blob: new Blob([new Uint8Array(20)], { type: 'audio/wav' }) }];
    expect(audioEligible(uploaded, assets, profile, [])).toBe(false);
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
    for (const mode of ['prompt', 'correction', 'model', 'confirmation'] as const)
      await audio.play(word, mode, ['model', 'correction'].includes(mode) ? .75 : 1);
    expect(utterances.map(utterance => utterance.text)).toEqual(['Find class.', "Let's try that one again. Find class.", "Let's learn. class.", 'class']);
    expect(utterances.map(utterance => utterance.rate)).toEqual([1, .75, .75, 1]);
    expect(utterances.every(utterance => utterance.voice === local)).toBe(true);
    expect(fetchClip).not.toHaveBeenCalled();
    audio.dispose();
  });

  it('slows approved recordings with pitch preservation using preflighted bytes and releases cached URLs', async () => {
    const blob = new Blob([new Uint8Array(20)], { type: 'audio/wav' });
    const sources: { buffer?: AudioBuffer; onended?: () => void; start: () => void }[] = [];
    vi.stubGlobal('AudioContext', class {
      state = 'running'; resume = async () => {}; close = async () => {};
      decodeAudioData = async () => ({} as AudioBuffer);
      createGain = () => ({ gain: { value: 1 }, connect() {}, disconnect() {} });
      createBufferSource() {
        const source = { buffer: undefined as AudioBuffer | undefined, onended: undefined as (() => void) | undefined,
          connect() {}, disconnect() {}, stop() {}, start() { queueMicrotask(() => source.onended?.()); } };
        sources.push(source); return source;
      }
    });
    const clips: HTMLAudioElement[] = [];
    vi.stubGlobal('Audio', class {
      constructor(public src: string) { clips.push(this as unknown as HTMLAudioElement); }
      onended?: () => void; pause() {};
      play = async () => { queueMicrotask(() => this.onended?.()); };
    });
    const fetchClip = vi.fn(async () => ({ ok: true, blob: async () => blob, arrayBuffer: async () => blob.arrayBuffer() }));
    vi.stubGlobal('fetch', fetchClip);
    const createUrl = vi.spyOn(URL, 'createObjectURL'), revokeUrl = vi.spyOn(URL, 'revokeObjectURL');
    const audio = new WordAudio({ ...newProfile(), cuesReviewed: true }, [], []);
    try {
      await audio.prepare([word]);
      const preflightFetches = fetchClip.mock.calls.length;
      await audio.play(word, 'model', .75);
      await audio.play(word, 'prompt', .75);
      expect(clips.map(clip => [clip.playbackRate, clip.preservesPitch])).toEqual([[.75, true], [.75, true]]);
      expect(clips[0].src).toBe(clips[1].src);
      expect(fetchClip.mock.calls).toHaveLength(preflightFetches);
      expect(createUrl).toHaveBeenCalledTimes(1);
      const before = sources.length;
      await audio.play(word, 'confirmation', 1);
      expect(sources.length).toBe(before + 1); // Normal recordings still use the decoded Web Audio buffer.
      expect(clips).toHaveLength(2);
      audio.dispose();
      expect(revokeUrl).toHaveBeenCalledWith(clips[0].src);
    } finally { audio.dispose(); createUrl.mockRestore(); revokeUrl.mockRestore(); }
  });
});
