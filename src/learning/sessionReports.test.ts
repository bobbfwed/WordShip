import { expect, it } from 'vitest';
import { reportForPlayLog, summarizeSessionEvents } from './sessionReports';
import type { PracticeEvent, Session } from './records';

const event = (patch: Partial<PracticeEvent>): PracticeEvent => ({ eventId: crypto.randomUUID(), profileId: 'pilot', deviceId: 'device', sessionId: 'old',
  promptId: crypto.randomUUID(), contentId: 'word', subject: 'words', phase: 'assist', attemptIndex: 0, choice: 'word', firstChoice: false,
  priorHelp: true, replayCount: 0, inputMode: 'precision', outcome: 'modeled_completion', timestamp: '2026-01-01T00:00:00Z', activeMs: 0, ...patch });

it('counts first introductions once and keeps familiar modeling, independent errors and guided retries separate', () => {
  const intro = event({}), familiarModel = event({ sessionId: 'later', timestamp: '2026-01-02T00:00:00Z' });
  const fresh = event({ sessionId: 'later', contentId: 'fresh', timestamp: familiarModel.timestamp });
  const incorrect = event({ sessionId: 'later', outcome: 'independent_incorrect', firstChoice: true, priorHelp: false, timestamp: familiarModel.timestamp, replayCount: 1 });
  const guided = event({ ...incorrect, eventId: 'guided', attemptIndex: 1, outcome: 'assisted_correct', firstChoice: false, priorHelp: true, replayCount: 2 });
  const skipped = event({ sessionId: 'later', contentId: 'unanswered', outcome: 'user_skipped', timestamp: familiarModel.timestamp });
  const selected = [familiarModel, fresh, incorrect, guided, guided, skipped];
  const report = summarizeSessionEvents(selected, [intro, ...selected]);
  expect(report).toMatchObject({ newWords: 1, reinforced: 1, modeled: 2, independentWrong: 1, assistedRight: 1, newModeled: 1, oldModeled: 1, skipped: 1, replays: 2 });
});

it('joins actual missions and learning accomplishments to the play session, including an early exit', () => {
  const base: Session = { id: 'one', profileId: 'pilot', playSessionId: 'tab', seed: 1, plannedSubjects: ['words'], activeDurationMs: 50,
    startedAt: '2026-01-01T00:00:00Z', endedAt: null, endReason: null, completedPromptCount: 0 };
  const selected = event({ sessionId: 'one', activeMs: 200 });
  const result = reportForPlayLog({ id: JSON.stringify(['pilot', 'tab']), profileId: 'pilot', startedAt: base.startedAt, updatedAt: base.startedAt,
    endedAt: null, menuDurationMs: 0, missionDurationMs: 500, missionCount: 0 }, [base, { ...base, id: 'early-exit' }, { ...base, id: 'elsewhere', playSessionId: 'other' }], [selected]);
  expect(result).toMatchObject({ missionCount: 2, newWords: 1, activeDurationMs: 250 });
});
