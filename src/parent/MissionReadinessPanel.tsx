import { subjectReadiness, readinessMessage } from '../learning/readiness';
import { missionComposition, selectedSubjects, subjectNames, subjectSettings } from '../learning/subjects';
import type { AudioAsset } from '../learning/records';
import type { PhonicsItem } from '../learning/challenges';
import type { Profile, Word } from '../storage/repository';

export function MissionReadinessPanel({ profile, words, sounds, assets, voices }: {
  profile: Profile; words: Word[]; sounds: PhonicsItem[]; assets: AudioAsset[]; voices: SpeechSynthesisVoice[];
}) {
  const settings = subjectSettings(profile.subjects);
  const configured = selectedSubjects('mixed', settings);
  const composition = missionComposition(profile.missionComposition);
  return <section className="parent-panel" aria-labelledby="mission-readiness-heading">
    <h2 id="mission-readiness-heading">Mission readiness on this device</h2>
    <p>Mixed uses the subjects and question blocks saved below. Each included subject needs to be ready; the child can also choose to continue with ready subjects.</p>
    {!configured.length && <p>Enable a subject below, add its question block, then save parent settings.</p>}
    <ul>{configured.map(subject => {
      const result = subjectReadiness(subject, words, sounds, assets, profile, voices);
      const scheduled = composition.some(block => block.subject === subject);
      return <li key={subject}><strong>{subjectNames[subject]}:</strong> {!scheduled ? 'Add a question block below and save parent settings.' : result.ready ? 'Ready.' : readinessMessage(subject, result)}
        {scheduled && result.words.length > 0 && <span> Words to review: {result.words.map(word => word.displayText).join(', ')}.</span>}
      </li>;
    })}</ul>
    <p className="fine-print">Whole-word speech uses the selected device voice by default. Voice availability and remote speech consent are checked on each device. A word marked for pronunciation review stays out of missions until the parent clears that flag. Recording-only mode still needs an approved recording.</p>
  </section>;
}
