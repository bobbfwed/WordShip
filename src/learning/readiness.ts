import { audioEligible, fallbackVoice, isWordPronunciationApproved, soundEligible, wordAudioFile } from '../audio/words';
import type { AudioAsset } from './records';
import type { PhonicsItem } from './challenges';
import type { Profile, Word } from '../storage/repository';
import { subjectSettings, type Subject, type SubjectSettings } from './subjects';

export type ReadinessIssue = 'no_words' | 'word_audio' | 'no_sounds' | 'sound_audio' | 'math_disabled' | 'muted' | 'voice_unavailable' | 'voice_consent';
export type SubjectReadiness = { ready: boolean; issues: ReadinessIssue[]; words: Word[] };

/** Resolve only the content and cues a selected subject will actually use. */
export function subjectReadiness(subject: Subject, words: Word[], sounds: PhonicsItem[], assets: AudioAsset[], profile: Profile,
  voices: SpeechSynthesisVoice[], savedSettings?: Partial<SubjectSettings>): SubjectReadiness {
  const settings = subjectSettings(savedSettings ?? profile.subjects);
  const activeWords = words.filter(word => word.active && word.priority !== 'paused');
  const issues: ReadinessIssue[] = [];
  if (subject === 'math') {
    if (!(settings.addition || settings.subtraction)) issues.push('math_disabled');
    return { ready: issues.length === 0, issues, words: [] };
  }
  if ((profile.narrationVolume ?? 1) <= 0) issues.push('muted');
  if (subject === 'phonics') {
    const enabled = sounds.filter(sound => sound.enabled);
    if (!enabled.length) issues.push('no_sounds');
    if (enabled.some(sound => !soundEligible(sound, assets))) issues.push('sound_audio');
    return { ready: issues.length === 0, issues, words: [] };
  }
  if (!activeWords.length) issues.push('no_words');
  // The narrator library, a recording or the device voice can say a word. Only
  // words outside the library and without a recording depend on device setup.
  const unready = activeWords.filter(word => !audioEligible(word, assets, profile, voices));
  if (unready.length) issues.push('word_audio');
  if (activeWords.some(word => isWordPronunciationApproved(word) && !wordAudioFile(word, assets)) && !fallbackVoice(profile, voices)) {
    const voice = profile.voiceURI ? voices.find(v => v.voiceURI === profile.voiceURI) : undefined;
    issues.push(voice && !voice.localService && !profile.remoteVoiceConsent ? 'voice_consent' : 'voice_unavailable');
  }
  return { ready: issues.length === 0, issues, words: unready };
}

export function readinessMessage(subject: Subject, result: SubjectReadiness): string {
  const reasons: Record<ReadinessIssue, string> = {
    no_words: 'add an active word', word_audio: 'clear any pronunciation review flags and give words outside the voice library a recording or an available device voice',
    no_sounds: 'add and approve a Sounds recording',
    sound_audio: 'approve every Sounds recording', math_disabled: 'enable addition or subtraction',
    muted: 'turn narration volume up', voice_unavailable: 'choose and save an available device voice',
    voice_consent: 'choose a local voice or allow remote device speech',
  };
  const label = subject === 'words' ? 'Words' : subject === 'spelling' ? 'Spelling' : subject === 'phonics' ? 'Sounds' : 'Math';
  return `${label} needs a parent to ${[...new Set(result.issues)].map(issue => reasons[issue]).join(' and ')}.`;
}
