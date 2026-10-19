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
const makeSound = (): PhonicsItem => ({ id: 'sound', profileId: 'p', soundId: 'm', parentLabel: '/m/', allowedGraphemes: ['m'], enabled: true,
  approved: true, audioRef: 'sound-clip' } as PhonicsItem);

describe('per-subject mission readiness', () => {
  it('allows a reviewed mixed Words + Math launch and does not require word cues for Spelling', () => {
    const profile = { ...newProfile(), voiceURI: voice.voiceURI, cuesReviewed: false };
    const words = [makeWord()];
    expect(subjectReadiness('words', words, [], [], profile, [voice]).ready).toBe(true);
    expect(subjectReadiness('spelling', words, [], [], profile, [voice]).ready).toBe(true);
    expect(subjectReadiness('math', [], [], [], profile, []).ready).toBe(true);
  });

  it('reports unavailable and unconsented voices without treating saved local recordings as fallback', () => {
    const remote = { voiceURI: 'cloud-voice', localService: false } as SpeechSynthesisVoice;
    const profile = { ...newProfile(), voiceURI: remote.voiceURI };
    const result = subjectReadiness('words', [makeWord('approved_recording')], [], [], profile, [remote]);
    expect(result.ready).toBe(false);
    expect(result.issues).not.toContain('word_audio');
    expect(result.words).toEqual([]);
    expect(result.issues).toContain('voice_consent');
    expect(readinessMessage('words', result)).toContain('allow remote device speech');
    const missing = subjectReadiness('words', [makeWord('approved_recording')], [], [], profile, []);
    expect(missing.issues).toContain('voice_unavailable');
    expect(readinessMessage('words', missing)).toContain('save an available device voice');
    expect(missing.words).toEqual([]);
    const newWord = subjectReadiness('words', [makeWord('needs_preview_or_approved_clip')], [], [], profile, []);
    expect(newWord.issues).toEqual(['word_audio', 'voice_unavailable']);
  });

  it('requires local recording bytes, parent approval, cue review only for Words, and audible narration', () => {
    const blob = new Blob([new Uint8Array([1])]);
    const word = { ...makeWord('approved_recording'), audioRef: 'clip' };
    const asset = { id: 'clip', wordId: word.id, blob, approved: true, transcript: word.normalizedText } as AudioAsset;
    const profile = { ...newProfile(), cuesReviewed: false };
    expect(subjectReadiness('words', [word], [], [asset], profile, []).issues).toEqual(['review_cues']);
    expect(subjectReadiness('spelling', [word], [], [asset], profile, []).ready).toBe(true);
    expect(subjectReadiness('words', [makeWord()], [], [], profile, []).issues).toContain('word_audio');
    expect(subjectReadiness('math', [], [], [], { ...profile, narrationVolume: 0 }, []).ready).toBe(true);
    expect(subjectReadiness('spelling', [word], [], [asset], { ...profile, narrationVolume: 0 }, []).issues).toContain('muted');
  });

  it('keeps Sounds gated on approved saved audio and Math gated on an enabled operation', () => {
    const profile = { ...newProfile(), subjects: { ...subjectSettings(), addition: false, subtraction: false } };
    expect(subjectReadiness('phonics', [], [makeSound()], [], profile, []).issues).toContain('sound_audio');
    expect(subjectReadiness('math', [], [], [], profile, []).issues).toContain('math_disabled');
  });
});
