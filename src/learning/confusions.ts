import type { PracticeEvent } from './records';
import { eligibleFirstChoice } from './review';

export function totalReplays(events: PracticeEvent[]) {
  const prompts = new Map<string, number>();
  for (const event of events) {
    const key = JSON.stringify([event.profileId, event.sessionId, event.promptId]);
    prompts.set(key, Math.max(prompts.get(key) ?? 0, event.replayCount));
  }
  return [...prompts.values()].reduce((sum, value) => sum + value, 0);
}

export function recentConfusions(events: PracticeEvent[], limit = 30) {
  const seen = new Set<string>();
  const counts = new Map<string, { choice: string; count: number; lastAt: string }>();
  for (const event of [...events].sort((a, b) => b.timestamp.localeCompare(a.timestamp))) {
    const key = JSON.stringify([event.profileId, event.sessionId, event.promptId, event.attemptIndex]);
    if (seen.has(key)) continue; seen.add(key);
    if (!eligibleFirstChoice(event)) continue;
    if (--limit < 0) break;
    if (event.outcome !== 'independent_incorrect' || !event.choice) continue;
    const current = counts.get(event.choice);
    counts.set(event.choice, { choice: event.choice, count: (current?.count ?? 0) + 1, lastAt: current?.lastAt ?? event.timestamp });
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || b.lastAt.localeCompare(a.lastAt));
}
