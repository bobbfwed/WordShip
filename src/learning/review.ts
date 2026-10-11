import defaults from '../../default-config.json';
import type { PracticeEvent } from './records';
import { addDays, localDate } from './dates';

export type PracticeSummary = {
  status: 'New' | 'Practicing' | 'Ready for review';
  eligibleFirstChoices: number; independentCorrect: number;
  assistedCompletions: number; teachingCompletions: number; unanswered: number;
  recentFirstChoices: PracticeEvent[]; lastPracticedAt: string | null;
  reviewDueAt: string | null; reviewStage: number; lastReviewSessionId: string | null;
};

export function eligibleFirstChoice(event: PracticeEvent): boolean {
  return event.firstChoice && !event.priorHelp && event.attemptIndex === 0
    && ['independent_correct', 'independent_incorrect'].includes(event.outcome);
}

// Rebuild one profile/content summary from committed target events, never distractors,
// retries, rewards or elapsed time. Callers scope the ledger before passing it here.
// No separate mutable review save can drift from the evidence ledger after a failed write.
export function summarizePractice(events: PracticeEvent[], timezone: string): PracticeSummary {
  const result: PracticeSummary = { status: 'New', eligibleFirstChoices: 0, independentCorrect: 0,
    assistedCompletions: 0, teachingCompletions: 0, unanswered: 0, recentFirstChoices: [],
    lastPracticedAt: null, reviewDueAt: null, reviewStage: 0, lastReviewSessionId: null };
  const seen = new Set<string>();
  const reviewMissions = new Set<string>();
  const ordered = [...events].sort((a, b) => a.timestamp.localeCompare(b.timestamp)
    || a.attemptIndex - b.attemptIndex || a.eventId.localeCompare(b.eventId));
  const rules = defaults.scheduling;
  for (const event of ordered) {
    const key = JSON.stringify([event.profileId, event.sessionId, event.promptId, event.attemptIndex]);
    if (seen.has(key)) continue;
    seen.add(key);
    result.lastPracticedAt = event.timestamp;
    if (event.outcome === 'assisted_correct') result.assistedCompletions++;
    if (event.outcome === 'modeled_completion') result.teachingCompletions++;
    if (['user_skipped', 'mission_end_unanswered', 'interrupted'].includes(event.outcome)) result.unanswered++;
    if (!eligibleFirstChoice(event)) continue;
    const day = localDate(new Date(event.timestamp), timezone);
    const correct = event.outcome === 'independent_correct';
    result.eligibleFirstChoices++;
    if (correct) result.independentCorrect++;
    result.recentFirstChoices = [...result.recentFirstChoices, event].slice(-rules.readyForReview.lastNFirstChoices);
    if (result.reviewDueAt) {
      if (day < result.reviewDueAt) continue; // Early practice must not postpone a review.
      if (!correct) {
        result.reviewDueAt = null; result.reviewStage = 0; result.lastReviewSessionId = null;
        // Require fresh readiness evidence after a failed due review, retaining lifetime counts.
        result.recentFirstChoices = [event];
      } else if (!reviewMissions.has(event.sessionId)) {
        result.reviewStage = Math.min(result.reviewStage + 1, rules.reviewIntervalsDays.length - 1);
        result.reviewDueAt = addDays(day, rules.reviewIntervalsDays[result.reviewStage]);
        result.lastReviewSessionId = event.sessionId;
        reviewMissions.add(event.sessionId);
      }
      continue;
    }
    const recent = result.recentFirstChoices;
    if (recent.length === rules.readyForReview.lastNFirstChoices
      && recent.filter(item => item.outcome === 'independent_correct').length >= rules.readyForReview.minimumCorrect
      && new Set(recent.map(item => item.sessionId)).size >= rules.readyForReview.minimumMissions
      && new Set(recent.map(item => localDate(new Date(item.timestamp), timezone))).size >= rules.readyForReview.minimumLocalDays) {
      result.reviewDueAt = addDays(day, rules.reviewIntervalsDays[0]);
      result.lastReviewSessionId = event.sessionId;
      reviewMissions.add(event.sessionId);
    }
  }
  result.status = result.reviewDueAt ? 'Ready for review' : result.eligibleFirstChoices ? 'Practicing' : 'New';
  return result;
}
