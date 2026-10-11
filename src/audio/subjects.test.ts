import { afterEach, describe, expect, it, vi } from 'vitest';
import { WordAudio } from './words';
import { newProfile } from '../storage/repository';
import { mathChallenge, soundChallenge, type PhonicsItem } from '../learning/challenges';
import { subjectSettings } from '../learning/subjects';
import type { AudioAsset } from '../learning/records';
afterEach(() => { vi.unstubAllGlobals(); });
function mocks() {
  const utterances: SpeechSynthesisUtterance[] = [], buffers: AudioBuffer[] = [], media: HTMLAudioElement[] = [];
  vi.stubGlobal('AudioContext', class {
    state = 'running'; resume = async () => {}; close = async () => {}; decodeAudioData = async () => ({ fixture: true });
    createGain = () => ({ gain: { value: 1 }, connect() {}, disconnect() {} });
    createBufferSource() { const source = { buffer: undefined as AudioBuffer | undefined, onended: undefined as (() => void) | undefined, connect() {}, disconnect() {}, stop() {}, start() { buffers.push(source.buffer!); queueMicrotask(() => source.onended?.()); } }; return source; }
  });
  vi.stubGlobal('Audio', class { constructor(public src: string) { media.push(this as unknown as HTMLAudioElement); } onended?: () => void; pause() {} play = async () => { queueMicrotask(() => this.onended?.()); }; });
  vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
  const synth = { cancel() {}, speak(utterance: SpeechSynthesisUtterance) { utterances.push(utterance); queueMicrotask(() => utterance.onend?.({} as SpeechSynthesisEvent)); } };
  vi.stubGlobal('window', { speechSynthesis: synth }); vi.stubGlobal('speechSynthesis', synth);
  return { utterances, buffers, media };
}
const voice = { voiceURI: 'local', lang: 'en-US', localService: true } as SpeechSynthesisVoice;
describe('subject narration', () => {
  it('math works with no voice and narrates question versus Help at the requested rate when available', async () => {
    const { utterances } = mocks(), task = mathChallenge(subjectSettings(), () => .4);
    const silent = new WordAudio(newProfile(), [], []); await silent.play(task.target, 'prompt'); expect(utterances).toEqual([]); silent.dispose();
    const audio = new WordAudio({ ...newProfile(), voiceURI: voice.voiceURI }, [voice], []);
    await audio.play(task.target, 'prompt'); await audio.play(task.target, 'model', .75); await audio.play(task.target, 'confirmation');
    expect(utterances.map(entry => entry.rate)).toEqual([1, .75, 1]); expect(utterances[0].text.endsWith('?')).toBe(true); expect(utterances[1].text).toContain(`equals ${task.target.fact.answer}`); audio.dispose();
  });
  it('phonemes always use the approved recording, never phoneme strings or letter names in TTS', async () => {
    const { utterances, buffers, media } = mocks();
    const sound: PhonicsItem = { id: 'sound-m', soundId: 'm', parentLabel: '/m/', allowedGraphemes: ['m'], approved: true, enabled: true, audioRef: 'clip' };
    const asset: AudioAsset = { id: 'clip', wordId: sound.id, hash: 'fixture', mimeType: 'audio/wav', transcript: 'm', approved: true, blob: new Blob([new Uint8Array(24)], { type: 'audio/wav' }) };
    const target = soundChallenge(sound, [sound], () => .4, false).target;
    const audio = new WordAudio({ ...newProfile(), voiceURI: voice.voiceURI }, [voice], [asset]); await audio.preparePhonics([sound]);
    await audio.play(target, 'prompt'); await audio.play(target, 'model', .75); await audio.play(target, 'confirmation');
    expect(utterances.map(entry => entry.text)).toEqual(['Listen to the sound.', "Let's learn this sound."]); expect(buffers).toHaveLength(2); expect(media.map(entry => [entry.playbackRate, entry.preservesPitch])).toEqual([[.75, true]]);
    audio.dispose();
    const unavailable = new WordAudio(newProfile(), [voice], [{ ...asset, approved: false }]); await expect(unavailable.preparePhonics([sound])).rejects.toThrow('approve'); await expect(unavailable.play(target, 'prompt')).rejects.toThrow('approved recording'); unavailable.dispose();
  });
});
