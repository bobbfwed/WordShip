import { useMemo } from 'react';
import type { PracticeEvent, Session } from '../learning/records';
import { summarizePacing } from '../learning/pacing';

export type PacingPanelProps = { profileId: string; sessions: Session[]; events: PracticeEvent[]; stars: number; ownedParts?: string[] };
const duration = (ms: number) => {
  const minutes = Math.floor(ms / 60_000), seconds = Math.floor(ms / 1000) % 60;
  return minutes ? `${minutes}m ${seconds}s` : `${seconds}s`;
};

export function PacingPanel({ profileId, sessions, events, stars, ownedParts = [] }: PacingPanelProps) {
  const pace = useMemo(() => summarizePacing(sessions, events, profileId, stars, ownedParts), [sessions, events, profileId, stars, ownedParts]);
  return <section className="parent-panel pacing-panel" aria-labelledby="pacing-heading">
    <h2 id="pacing-heading">Practice pace</h2>
    <p>Historical estimates from saved learning missions for this profile. Assisted and modeled completions count toward Stars earned. Pace uses ended missions and excludes menus, Parent time and pauses.</p>
    <ul className="pacing-metrics">
      <li><strong>{pace.completedPrompts}</strong> completed prompts ({pace.independentPrompts} independent; {pace.assistedPrompts} assisted; {pace.modeledPrompts} modeled)</li>
      {pace.excludedCompletions > 0 && <li>{pace.excludedCompletions} completion{pace.excludedCompletions === 1 ? '' : 's'} excluded from pace because the mission is unfinished or has no recorded active time.</li>}
      <li><strong>{pace.retryAttempts}</strong> retry attempts</li>
      <li><strong>{duration(pace.activeMissionMs)}</strong> active mission time</li>
      <li>{pace.starsPerMinute === null ? 'Stars per minute unavailable: not enough timed completions.' : <><strong>{pace.starsPerMinute.toFixed(1)}</strong> Stars per active minute, based on historical completions</>}</li>
    </ul>
    {pace.nextStarGap === null ? <p>No Adventure Star unlock remains in the current reward track.</p>
      : pace.estimatedMinutesToNextStar === null ? <p>The next Adventure Star reward needs {pace.nextStarGap} more Star{pace.nextStarGap === 1 ? '' : 's'}. Time estimate unavailable until a completed, timed mission has at least one completed prompt.</p>
        : <p>At this historical pace, the next Adventure Star reward ({pace.nextStarGap} more Star{pace.nextStarGap === 1 ? '' : 's'}) is estimated in about {duration(pace.estimatedMinutesToNextStar * 60_000)}. This is a pace estimate, not a measured unlock duration.</p>}
    <p>Salvage earning pace is not measured here.</p>
  </section>;
}
