import { describe, expect, it } from 'vitest';
import type { PracticeEvent, Session } from './records';
import { summarizePacing } from './pacing';
import { rewards } from './progression';

const session = (id: string, profileId: string, activeDurationMs: number, ended = true): Session => ({
  id, profileId, seed: 1, plannedSubjects: ['words'], activeDurationMs, startedAt: '2026-10-18T10:00:00Z',
  endedAt: ended ? '2026-10-18T10:01:00Z' : null, endReason: ended ? 'complete' : null, completedPromptCount: 0,
});
const event = (overrides: Partial<PracticeEvent> & Pick<PracticeEvent, 'eventId' | 'sessionId' | 'promptId' | 'profileId' | 'outcome'>): PracticeEvent => ({
  deviceId: 'device', contentId: overrides.promptId, subject: 'words', phase: 'answer', attemptIndex: 0,
  choice: null, firstChoice: true, priorHelp: false, replayCount: 0, inputMode: 'touch',
  timestamp: '2026-10-18T10:00:10Z', activeMs: 1000, ...overrides,
});
const allRewardsOwned = rewards.flatMap(reward => reward.parts.map(part => `${part.split(':')[0]}:${part.split(':')[1]}`));

describe('summarizePacing', () => {
  it('deduplicates records and separates mixed assistance, modeling, and retries', () => {
    const s = session('s1', 'a', 60_000);
    const events = [
      event({ eventId: 'wrong', profileId: 'a', sessionId: 's1', promptId: 'p1', outcome: 'independent_incorrect' }),
      event({ eventId: 'helped', profileId: 'a', sessionId: 's1', promptId: 'p1', attemptIndex: 1, outcome: 'assisted_correct', priorHelp: true }),
      event({ eventId: 'helped', profileId: 'a', sessionId: 's1', promptId: 'p1', attemptIndex: 1, outcome: 'assisted_correct', priorHelp: true }),
      event({ eventId: 'modeled', profileId: 'a', sessionId: 's1', promptId: 'p2', outcome: 'modeled_completion' }),
      event({ eventId: 'independent', profileId: 'a', sessionId: 's1', promptId: 'p3', outcome: 'independent_correct' }),
      event({ eventId: 'false-independent', profileId: 'a', sessionId: 's1', promptId: 'p4', outcome: 'independent_correct', firstChoice: false }),
    ];
    expect(summarizePacing([s, s], events, 'a', 4)).toMatchObject({
      completedPrompts: 4, independentPrompts: 1, assistedPrompts: 2, modeledPrompts: 1,
      retryAttempts: 1, activeMissionMs: 60_000, starsPerMinute: 4, nextStarGap: 1,
      estimatedMinutesToNextStar: 0.25,
    });
  });

  it('uses the same ended timed sessions for rate numerator and denominator', () => {
    const sessions = [session('timed', 'a', 60_000), session('open', 'a', 0, false), session('no-time', 'a', 0)];
    const events = [
      event({ eventId: 't1', profileId: 'a', sessionId: 'timed', promptId: 'p1', outcome: 'independent_correct' }),
      event({ eventId: 'u1', profileId: 'a', sessionId: 'open', promptId: 'p2', outcome: 'assisted_correct' }),
      event({ eventId: 'u2', profileId: 'a', sessionId: 'no-time', promptId: 'p3', outcome: 'modeled_completion' }),
    ];
    expect(summarizePacing(sessions, events, 'a', 0)).toMatchObject({
      completedPrompts: 3, excludedCompletions: 2, activeMissionMs: 60_000, starsPerMinute: 1,
      assistedPrompts: 1, modeledPrompts: 1, estimatedMinutesToNextStar: 5,
    });
  });

  it('does not divide by time when no prompts completed in timed sessions', () => {
    const result = summarizePacing([session('s', 'a', 60_000)], [], 'a', 0);
    expect(result).toMatchObject({ completedPrompts: 0, activeMissionMs: 60_000, starsPerMinute: null, estimatedMinutesToNextStar: null });
  });

  it('isolates profiles and returns no estimate without a completed timed prompt', () => {
    const sessions = [session('mine', 'a', 0), session('theirs', 'b', 300_000)];
    const events = [
      event({ eventId: 'mine-event', profileId: 'a', sessionId: 'mine', promptId: 'p', outcome: 'independent_correct' }),
      event({ eventId: 'other-event', profileId: 'b', sessionId: 'theirs', promptId: 'q', outcome: 'independent_correct' }),
      event({ eventId: 'orphan', profileId: 'a', sessionId: 'theirs', promptId: 'r', outcome: 'independent_correct' }),
    ];
    expect(summarizePacing(sessions, events, 'a', 0)).toMatchObject({ completedPrompts: 1, excludedCompletions: 1, activeMissionMs: 0, starsPerMinute: null, estimatedMinutesToNextStar: null, nextStarGap: 5 });
  });

  it('skips already-owned reward thresholds and reports no remaining reward when all are owned', () => {
    const oneThreshold = summarizePacing([], [], 'a', 0, ['weapon:weapon.twin-needles']);
    expect(oneThreshold.nextStarGap).toBe(15);
    expect(summarizePacing([], [], 'a', 100_000, allRewardsOwned).nextStarGap).toBeNull();
  });
});
