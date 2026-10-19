import type { PracticeEvent, Session } from './records';
import { nextReward } from './progression';

const completionOutcomes = new Set(['independent_correct', 'assisted_correct', 'modeled_completion']);
const stable = (value: unknown) => JSON.stringify(value);

export type PacingSummary = {
  completedPrompts: number;
  independentPrompts: number;
  assistedPrompts: number;
  modeledPrompts: number;
  retryAttempts: number;
  excludedCompletions: number;
  activeMissionMs: number;
  starsPerMinute: number | null;
  nextStarGap: number | null;
  estimatedMinutesToNextStar: number | null;
};

export function summarizePacing(sessions: Session[], events: PracticeEvent[], profileId: string, stars: number, ownedParts: string[] = []): PacingSummary {
  const groupedSessions = new Map<string, Session[]>();
  for (const session of sessions) if (session.profileId === profileId) groupedSessions.set(session.id, [...(groupedSessions.get(session.id) ?? []), session]);
  const ownedSessions = new Map([...groupedSessions].map(([id, copies]) => {
    // Duplicate snapshots can differ during sync; use the greatest compatible duration deterministically.
    const sorted = [...copies].sort((a, b) => stable(a).localeCompare(stable(b)));
    const ended = sorted.filter(item => item.endedAt !== null);
    const canonical = ended.length ? ended.at(-1)! : sorted.at(-1)!;
    const durations = copies.map(item => item.activeDurationMs).filter(Number.isFinite);
    return [id, { ...canonical, activeDurationMs: durations.length ? Math.max(...durations) : 0 }] as const;
  }));

  const groupedEvents = new Map<string, PracticeEvent[]>();
  for (const event of events) {
    if (event.profileId !== profileId || !ownedSessions.has(event.sessionId)) continue;
    groupedEvents.set(event.eventId, [...(groupedEvents.get(event.eventId) ?? []), event]);
  }
  const uniqueEvents = [...groupedEvents.values()].map(copies => [...copies].sort((a, b) => stable(a).localeCompare(stable(b))).at(-1)!);
  const byPrompt = new Map<string, PracticeEvent[]>();
  for (const event of uniqueEvents) {
    const key = `${event.sessionId}\u0000${event.promptId}`;
    byPrompt.set(key, [...(byPrompt.get(key) ?? []), event]);
  }

  let retryAttempts = 0;
  const completed = new Map<string, 'independent' | 'assisted' | 'modeled'>();
  for (const [key, promptEvents] of byPrompt) {
    retryAttempts += promptEvents.filter(event => event.attemptIndex > 0).length;
    const successful = promptEvents.filter(event => completionOutcomes.has(event.outcome));
    if (!successful.length) continue;
    if (successful.some(event => event.outcome === 'modeled_completion')) {
      completed.set(key, 'modeled');
      continue;
    }
    const tainted = promptEvents.some(event => event.outcome === 'independent_incorrect' || event.outcome === 'assisted_incorrect') ||
      successful.some(event => event.outcome === 'assisted_correct' || !event.firstChoice || event.priorHelp || event.attemptIndex > 0);
    completed.set(key, tainted ? 'assisted' : 'independent');
  }

  const usableSessions = [...ownedSessions.values()].filter(session => session.endedAt !== null && Number.isFinite(session.activeDurationMs) && session.activeDurationMs > 0);
  const timedSessionIds = new Set(usableSessions.map(session => session.id));
  const completedAll = [...completed.entries()];
  const timedCompletions = completedAll.filter(([key]) => timedSessionIds.has(key.slice(0, key.indexOf('\u0000'))));
  const activeMissionMs = usableSessions.reduce((sum, session) => sum + session.activeDurationMs, 0);
  const starsPerMinute = timedCompletions.length > 0 && activeMissionMs > 0 ? timedCompletions.length / (activeMissionMs / 60_000) : null;
  const target = nextReward(Math.max(0, stars), ownedParts)?.stars;
  const nextStarGap = target === undefined ? null : Math.max(0, target - Math.max(0, stars));
  return {
    completedPrompts: completedAll.length,
    independentPrompts: completedAll.filter(([, kind]) => kind === 'independent').length,
    assistedPrompts: completedAll.filter(([, kind]) => kind === 'assisted').length,
    modeledPrompts: completedAll.filter(([, kind]) => kind === 'modeled').length,
    retryAttempts, excludedCompletions: completedAll.length - timedCompletions.length,
    activeMissionMs, starsPerMinute, nextStarGap,
    estimatedMinutesToNextStar: nextStarGap === null || starsPerMinute === null ? null : nextStarGap / starsPerMinute,
  };
}
