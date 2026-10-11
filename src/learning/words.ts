import defaults from '../../default-config.json';
import type { Word } from '../storage/repository';
import type { PracticeEvent } from './records';
import { ageDays } from './dates';
import { summarizePractice, type PracticeSummary } from './review';

export type Priority = 'rare' | 'normal' | 'focus' | 'paused';

export function parseWords(text: string): { accepted: string[]; rejected: string[] } {
  const accepted = new Set<string>(), rejected = new Set<string>();
  for (const raw of text.split(/[\n\r,;\t]+/)) {
    const word = raw.trim().toLowerCase().replaceAll('’', "'");
    if (!word) continue;
    if (word.length <= 12 && /^[a-z]+(?:['-][a-z]+)*$/.test(word)) accepted.add(word);
    else rejected.add(raw.trim());
  }
  return { accepted: [...accepted], rejected: [...rejected] };
}

export function seededRandom(seed: number): () => number {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let value = Math.imul(seed ^ seed >>> 15, 1 | seed);
    value ^= value + Math.imul(value ^ value >>> 7, 61 | value);
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: T[], random: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const next = Math.floor(random() * (i + 1));
    [result[i], result[next]] = [result[next], result[i]];
  }
  return result;
}

export function weightFactors(word: Word, today: string, practice?: PracticeSummary) {
  const rules = defaults.scheduling;
  const age = ageDays(word.introducedDate, today);
  const recency = rules.recencyWeights[age < rules.recentDaysExclusive ? 0 : age < rules.intermediateDaysExclusive ? 1 : 2];
  const priority = word.active ? rules.priorityWeights[word.priority] : 0;
  const due = Boolean(practice?.reviewDueAt && practice.reviewDueAt <= today);
  const need = practice?.recentFirstChoices.slice(-3).some(event => event.outcome === 'independent_incorrect')
    ? rules.needWeights.recentWrong : (practice?.eligibleFirstChoices ?? 0) < 2
    ? rules.needWeights.sparseEvidence : practice?.reviewDueAt && !due
    ? rules.needWeights.reviewNotDue : rules.needWeights.default;
  const reviewDue = due ? rules.dueReviewMultiplier : 1;
  return { age, recency, priority, need, reviewDue, weight: recency * priority * need * reviewDue };
}

export function wordWeight(word: Word, today: string, practice?: PracticeSummary): number {
  return weightFactors(word, today, practice).weight;
}

// Explicit starter exclusions and common ambiguous isolated spoken-word pairs.
const similar = [new Set(['plug', 'rug']), new Set(['put', 'plug'])];
const homophones = ['to two too', 'there their they\'re', 'right write rite', 'sea see', 'sail sale', 'one won', 'here hear', 'by buy bye', 'for four', 'no know'].map(group => new Set(group.split(' ')));

export function decoysFor(target: Word, pool: Word[], established: boolean): Word[] {
  return pool.filter(word => word.id !== target.id && word.active && word.priority !== 'paused'
    && !homophones.some(group => group.has(target.normalizedText) && group.has(word.normalizedText))
    && (established || !similar.some(group => group.has(target.normalizedText) && group.has(word.normalizedText))));
}

export class WordScheduler {
  private history: string[] = [];
  private readonly coverage: string[];
  private readonly pool: Word[];
  private readonly evidence = new Map<string, PracticeEvent[]>();
  private readonly summaries = new Map<string, PracticeSummary>();
  private targetCount = 0;

  // The caller preflights approved audio; paused/archived content is also excluded here.
  constructor(pool: Word[], private readonly modeled: Set<string>,
    private readonly random: () => number, private today: string,
    events: PracticeEvent[] = [], private readonly timezone = 'UTC') {
    this.pool = pool.filter(word => word.active && word.priority !== 'paused');
    for (const event of events) {
      const list = this.evidence.get(event.contentId) ?? [];
      list.push(event); this.evidence.set(event.contentId, list);
    }
    for (const [id, list] of this.evidence) {
      const summary = summarizePractice(list, timezone);
      this.summaries.set(id, summary);
      if (summary.teachingCompletions || summary.eligibleFirstChoices || summary.assistedCompletions) this.modeled.add(id);
    }
    this.coverage = shuffle(this.pool.filter(word => !this.modeled.has(word.id)).map(word => word.id), random);
  }

  observe(event: PracticeEvent): void {
    const list = this.evidence.get(event.contentId) ?? [];
    if (list.some(item => item.profileId === event.profileId && item.sessionId === event.sessionId
      && item.promptId === event.promptId && item.attemptIndex === event.attemptIndex)) return;
    list.push(event); this.evidence.set(event.contentId, list);
    this.summaries.set(event.contentId, summarizePractice(list, this.timezone));
    if (['modeled_completion', 'independent_correct', 'assisted_correct'].includes(event.outcome)) this.modeled.add(event.contentId);
  }

  private cooled(pool: Word[]): Word[] {
    const candidates = pool.filter(word => !this.history.includes(word.id));
    if (candidates.length) return candidates;
    // Sparse pools relax two distinct targets to the previous target, then no exclusion.
    const withoutPrevious = pool.filter(word => word.id !== this.history.at(-1));
    return withoutPrevious.length ? withoutPrevious : pool;
  }

  next(today = this.today): { target: Word; modeled: boolean } {
    this.today = today;
    if (!this.pool.length) throw new Error('No eligible words.');
    const reserved = (this.targetCount + 1) % defaults.scheduling.reserveOlderEveryNWordTargets === 0;
    const older = reserved ? this.pool.filter(word => ageDays(word.introducedDate, today) >= defaults.scheduling.olderMinimumAgeDays) : [];
    // Relax within the older pool before falling back to all words; coverage waits its turn.
    const candidates = this.cooled(older.length ? older : this.pool);
    const coverageId = reserved ? undefined : this.coverage.find(id => candidates.some(word => word.id === id));
    let target = candidates.find(word => word.id === coverageId);
    if (!target) {
      let value = this.random() * candidates.reduce((sum, word) => sum + wordWeight(word, today, this.summaries.get(word.id)), 0);
      target = candidates.at(-1)!;
      for (const word of candidates) { value -= wordWeight(word, today, this.summaries.get(word.id)); if (value < 0) { target = word; break; } }
    }
    const coverageIndex = this.coverage.indexOf(target.id);
    if (coverageIndex >= 0) this.coverage.splice(coverageIndex, 1);
    this.history = [...this.history.filter(id => id !== target.id), target.id].slice(-defaults.scheduling.distinctTargetCooldown);
    this.targetCount++;
    return { target, modeled: !this.modeled.has(target.id) || this.pool.length === 1 };
  }
}
