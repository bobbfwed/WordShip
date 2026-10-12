import type { PlayLog, PracticeEvent, Session } from './records';
import { totalReplays } from './confusions';
const complete = (event: PracticeEvent) => ['independent_correct', 'assisted_correct', 'modeled_completion'].includes(event.outcome);
const right = (event: PracticeEvent) => ['independent_correct', 'assisted_correct'].includes(event.outcome);
const wrong = (event: PracticeEvent) => ['independent_incorrect', 'assisted_incorrect'].includes(event.outcome);

export function summarizeSessionEvents(selected: PracticeEvent[], history: PracticeEvent[]) {
  const unique = (events: PracticeEvent[]) => [...new Map(events.map(event => [event.eventId, event])).values()];
  const firstCompletions = new Map<string, PracticeEvent>();
  for (const event of unique(history).filter(event => event.subject === 'words' && complete(event))
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp) || a.activeMs - b.activeMs || a.attemptIndex - b.attemptIndex || a.eventId.localeCompare(b.eventId))) {
    if (!firstCompletions.has(event.contentId)) firstCompletions.set(event.contentId, event);
  }
  const events = unique(selected), wordEvents = events.filter(event => event.subject === 'words');
  const selectedIds = new Set(events.map(event => event.eventId));
  const newIds = new Set([...firstCompletions].filter(([, event]) => event.outcome === 'modeled_completion' && selectedIds.has(event.eventId)).map(([id]) => id));
  const newEvents = wordEvents.filter(event => newIds.has(event.contentId)), familiar = wordEvents.filter(event => !newIds.has(event.contentId));
  const count = (outcome: string) => events.filter(event => event.outcome === outcome).length;
  return { newWords: newIds.size, reinforced: new Set(familiar.filter(complete).map(event => event.contentId)).size,
    newRight: newEvents.filter(right).length, newWrong: newEvents.filter(wrong).length, newModeled: newEvents.filter(event => event.outcome === 'modeled_completion').length,
    oldRight: familiar.filter(right).length, oldWrong: familiar.filter(wrong).length, oldModeled: familiar.filter(event => event.outcome === 'modeled_completion').length,
    independentRight: count('independent_correct'), independentWrong: count('independent_incorrect'), assistedRight: count('assisted_correct'), assistedWrong: count('assisted_incorrect'),
    modeled: count('modeled_completion'), skipped: count('user_skipped'), unanswered: count('mission_end_unanswered') + count('interrupted'), replays: totalReplays(events),
    spelledWords: events.filter(event => event.subject === 'spelling' && complete(event)).length,
    spellingMistakes: events.filter(event => event.subject === 'spelling' && wrong(event)).length, spellingTimeouts: count('timed_out') };
}

export function playSessionKey(log: PlayLog): string | undefined {
  if (log.playSessionId) return log.playSessionId;
  try { const pair = JSON.parse(log.id); if (Array.isArray(pair) && pair[0] === log.profileId && typeof pair[1] === 'string') return pair[1]; } catch { /* Older unrelated IDs have no session link. */ }
}
export function reportForPlayLog(log: PlayLog, sessions: Session[], history: PracticeEvent[]) {
  const key = playSessionKey(log), missions = sessions.filter(session => session.profileId === log.profileId && key && session.playSessionId === key);
  const ids = new Set(missions.map(session => session.id)), events = history.filter(event => ids.has(event.sessionId));
  const activeDurationMs = missions.reduce((sum, session) => sum + Math.max(session.activeDurationMs,
    ...events.filter(event => event.sessionId === session.id).map(event => event.activeMs)), 0);
  return { ...summarizeSessionEvents(events, history), missionCount: missions.length || log.missionCount, activeDurationMs };
}
