import { audioEligible, isWordPronunciationApproved, recordingFor, soundEligible } from '../audio/words';
import type { AudioAsset } from './records';
import type { PhonicsItem } from './challenges';
import type { Profile, Word } from '../storage/repository';
import { subjectSettings, type Subject, type SubjectSettings } from './subjects';

export type ReadinessIssue = 'no_words' | 'word_audio' | 'review_cues' | 'no_sounds' | 'sound_audio' | 'math_disabled' | 'muted' | 'voice_unavailable' | 'voice_consent';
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
  // A missing/unauthorized device voice needs setup, not renewed approval of
  // every previously reviewed word. Recording mode still requires local bytes.
  const unready = activeWords.filter(word => profile.voiceURI ? !isWordPronunciationApproved(word) : !audioEligible(word, assets, profile, voices));
  if (unready.length) issues.push('word_audio');
  if (subject === 'words' && !profile.voiceURI && activeWords.some(word => recordingFor(word, assets)) && !profile.cuesReviewed)
    issues.push('review_cues');
  const voice = voices.find(v => v.voiceURI === profile.voiceURI);
  if (profile.voiceURI && !voice) issues.push('voice_unavailable');
  if (voice && !voice.localService && !profile.remoteVoiceConsent) issues.push('voice_consent');
  return { ready: issues.length === 0, issues, words: unready };
}

export function readinessMessage(subject: Subject, result: SubjectReadiness): string {
  const reasons: Record<ReadinessIssue, string> = {
    no_words: 'add an active word', word_audio: 'choose a device voice or add an approved recording for every active word, and clear any pronunciation review flags',
    review_cues: 'review the mission sounds', no_sounds: 'add and approve a Sounds recording',
    sound_audio: 'approve every Sounds recording', math_disabled: 'enable addition or subtraction',
    muted: 'turn narration volume up', voice_unavailable: 'choose and save an available device voice',
    voice_consent: 'choose a local voice or allow remote device speech',
  };
  const label = subject === 'words' ? 'Words' : subject === 'spelling' ? 'Spelling' : subject === 'phonics' ? 'Sounds' : 'Math';
  return `${label} needs a parent to ${[...new Set(result.issues)].map(issue => reasons[issue]).join(' and ')}.`;
}
