import { describe, expect, it } from 'vitest';
import starter from '../../starter-content.json';
import { newProfile, type Word } from '../storage/repository';
import type { AudioAsset } from './records';
import type { PhonicsItem } from './challenges';
import { readinessMessage, subjectReadiness } from './readiness';
import { subjectSettings } from './subjects';

const voice = { voiceURI: 'local-test', localService: true } as SpeechSynthesisVoice;
const makeWord = (audioStatus = 'approved_tts:old-voice'): Word => ({ ...starter.words[0], profileId: 'p', createdAt: '', introducedDate: '',
  priority: 'normal', audioRef: null, audioStatus } as Word);
// "zorp" is not in the narrator library, so it needs a recording or a device voice.
const outsideWord = (audioStatus = 'approved_tts:old-voice'): Word => ({ ...makeWord(audioStatus), id: 'w-zorp', normalizedText: 'zorp', displayText: 'zorp' });
const makeSound = (): PhonicsItem => ({ id: 'sound', profileId: 'p', soundId: 'm', parentLabel: '/m/', allowedGraphemes: ['m'], enabled: true,
  approved: true, audioRef: 'sound-clip' } as PhonicsItem);

describe('per-subject mission readiness', () => {
  it('allows default-approved whole-word TTS for mixed launch without requiring word cues for Spelling', () => {
    const profile = { ...newProfile(), voiceURI: voice.voiceURI, cuesReviewed: false };
    const words = [makeWord()];
    expect(subjectReadiness('words', words, [], [], profile, [voice]).ready).toBe(true);
    expect(subjectReadiness('spelling', words, [], [], profile, [voice]).ready).toBe(true);
    expect(subjectReadiness('math', [], [], [], profile, []).ready).toBe(true);
  });

  it('reports unavailable and unconsented voices only for words outside the narrator library', () => {
    const remote = { voiceURI: 'cloud-voice', localService: false } as SpeechSynthesisVoice;
    const profile = { ...newProfile(), voiceURI: remote.voiceURI };
    expect(subjectReadiness('words', [makeWord()], [], [], profile, [remote]).ready).toBe(true);
    const result = subjectReadiness('words', [outsideWord()], [], [], profile, [remote]);
    expect(result.issues).toEqual(['word_audio', 'voice_consent']);
    expect(readinessMessage('words', result)).toContain('allow remote device speech');
    const missing = subjectReadiness('words', [outsideWord()], [], [], profile, []);
    expect(missing.issues).toEqual(['word_audio', 'voice_unavailable']);
    expect(readinessMessage('words', missing)).toContain('save an available device voice');
    expect(subjectReadiness('words', [makeWord('needs_review')], [], [], profile, []).issues).toEqual(['word_audio']);
  });

  it('uses recordings or the narrator library without a cue review, and requires audible narration', () => {
    const blob = new Blob([new Uint8Array([1])]);
    const word = { ...outsideWord('approved_recording'), audioRef: 'clip' };
    const asset = { id: 'clip', wordId: word.id, blob, approved: true, transcript: word.normalizedText } as AudioAsset;
    const profile = { ...newProfile(), cuesReviewed: false };
    expect(subjectReadiness('words', [word], [], [asset], profile, []).ready).toBe(true);
    expect(subjectReadiness('spelling', [word], [], [asset], profile, []).ready).toBe(true);
    expect(subjectReadiness('words', [makeWord()], [], [], profile, []).ready).toBe(true);
    expect(subjectReadiness('words', [outsideWord()], [], [], profile, []).issues).toContain('word_audio');
    expect(subjectReadiness('math', [], [], [], { ...profile, narrationVolume: 0 }, []).ready).toBe(true);
    expect(subjectReadiness('spelling', [word], [], [asset], { ...profile, narrationVolume: 0 }, []).issues).toContain('muted');
  });

  it('keeps Sounds gated on approved saved audio and Math gated on an enabled operation', () => {
    const profile = { ...newProfile(), subjects: { ...subjectSettings(), addition: false, subtraction: false } };
    expect(subjectReadiness('phonics', [], [makeSound()], [], profile, []).issues).toContain('sound_audio');
    expect(subjectReadiness('math', [], [], [], profile, []).issues).toContain('math_disabled');
  });
});
