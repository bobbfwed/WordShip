import { describe, expect, it } from 'vitest';
import starter from '../../starter-content.json';
import type { Word } from '../storage/repository';
import type { PracticeEvent } from './records';
import { addDays, ageDays, localDate } from './dates';
import { summarizePractice } from './review';
import { decoysFor, seededRandom, weightFactors, WordScheduler } from './words';

const pool = starter.words.map(word => ({ ...word, priority: 'normal', introducedDate: '2026-10-10',
  createdAt: '2026-10-10T12:00:00Z', audioStatus: 'approved_recording' })) as Word[];
const timezone = 'America/Los_Angeles';
function event(index: number, patch: Partial<PracticeEvent> = {}): PracticeEvent {
  return { eventId: `event-${index}`, profileId: 'local-player', deviceId: 'test', sessionId: `mission-${Math.floor(index / 2)}`,
    promptId: `prompt-${index}`, contentId: pool[0].id, subject: 'words', phase: 'choice', attemptIndex: 0,
    choice: pool[0].normalizedText, firstChoice: true, priorHelp: false, replayCount: 0, inputMode: 'precision',
    outcome: 'independent_correct', timestamp: `${index < 4 ? '2026-10-09' : '2026-10-10'}T12:00:0${index % 10}Z`,
    activeMs: 1000, ...patch };
}
const readyEvents = () => Array.from({ length: 6 }, (_, index) => event(index));
const summarize = (events: PracticeEvent[]) => summarizePractice(events, timezone);
function scheduler(words = pool, history: PracticeEvent[] = [], modeled = new Set(words.map(word => word.id)), random = seededRandom(42)) {
  return new WordScheduler(words, modeled, random, '2026-10-10', history, timezone);
}

describe('word evidence and review dates', () => {
  it('requires six eligible first choices spanning three missions and two local days', () => {
    expect(summarize(readyEvents().slice(0, 5)).status).toBe('Practicing');
    expect(summarize(readyEvents().map(item => ({ ...item, sessionId: 'one' }))).status).toBe('Practicing');
    expect(summarize(readyEvents().map(item => ({ ...item, timestamp: '2026-10-10T12:00:00Z' }))).status).toBe('Practicing');
    expect(summarize(readyEvents().map((item, i) => i === 0 ? { ...item, outcome: 'independent_incorrect' } : item)))
      .toMatchObject({ status: 'Ready for review', reviewDueAt: '2026-10-11', reviewStage: 0, independentCorrect: 5 });
    expect(summarize(readyEvents().map((item, i) => i < 2 ? { ...item, outcome: 'independent_incorrect' } : item)).status).toBe('Practicing');
  });

  it('excludes modeled/help/retry/unanswered observations and duplicate callbacks', () => {
    const observations = [event(0), event(0, { eventId: 'duplicate' }),
      event(1, { priorHelp: true }), event(2, { attemptIndex: 1 }), event(3, { firstChoice: false }),
      event(4, { outcome: 'assisted_correct', firstChoice: false, priorHelp: true }),
      event(5, { outcome: 'modeled_completion', firstChoice: false, priorHelp: true }),
      event(6, { outcome: 'mission_end_unanswered', firstChoice: false })];
    expect(summarize(observations)).toMatchObject({ status: 'Practicing', eligibleFirstChoices: 1,
      independentCorrect: 1, assistedCompletions: 1, teachingCompletions: 1, unanswered: 1, reviewDueAt: null });
    expect(summarize([event(0, { firstChoice: false, outcome: 'modeled_completion' })]).status).toBe('New');
    expect(summarize([event(0, { replayCount: 3 })]).eligibleFirstChoices).toBe(1);
  });

  it('uses profile-local days rather than UTC dates or 24-hour elapsed periods', () => {
    const events = readyEvents().map((item, i) => ({ ...item,
      timestamp: i < 4 ? '2026-10-10T06:59:00Z' : '2026-10-10T07:01:00Z' }));
    expect(summarize(events).reviewDueAt).toBe('2026-10-11');
    expect(summarizePractice(events, 'UTC').status).toBe('Practicing');
    expect(localDate(new Date('2026-11-01T08:30:00Z'), timezone)).toBe('2026-11-01');
    expect(addDays('2026-11-01', 1)).toBe('2026-11-02');
    expect(ageDays('2026-10-31', '2026-11-02')).toBe(2);
  });

  it('keeps early successes, Help and unanswered due reviews from advancing or postponing review', () => {
    const initial = readyEvents();
    const early = event(6, { timestamp: '2026-10-10T13:00:00Z' });
    const help = event(7, { timestamp: '2026-10-11T12:00:00Z', outcome: 'assisted_correct', firstChoice: false });
    const unanswered = event(8, { timestamp: '2026-10-11T12:00:01Z', outcome: 'mission_end_unanswered', firstChoice: false });
    expect(summarize([...initial, early, help, unanswered])).toMatchObject({ reviewDueAt: '2026-10-11', reviewStage: 0 });
  });

  it('advances 1, 3, 7, 14 day intervals only on successful due reviews in later missions', () => {
    const events = readyEvents();
    for (const [index, day, due, stage] of [[6, '2026-10-11', '2026-10-14', 1],
      [7, '2026-10-14', '2026-10-21', 2], [8, '2026-10-21', '2026-11-04', 3],
      [9, '2026-11-04', '2026-11-18', 3]] as const) {
      events.push(event(index, { sessionId: `review-${index}`, timestamp: `${day}T12:00:00Z` }));
      expect(summarize(events)).toMatchObject({ reviewDueAt: due, reviewStage: stage });
      events.push(event(index + 10, { sessionId: `review-${index}`, timestamp: `${due}T12:00:00Z` }));
      expect(summarize(events)).toMatchObject({ reviewDueAt: due, reviewStage: stage });
      events.pop();
    }
    expect(summarize([...readyEvents(), event(6, { sessionId: 'mission-2', timestamp: '2026-10-11T12:00:00Z' })]))
      .toMatchObject({ reviewDueAt: '2026-10-11', reviewStage: 0 });
    expect(summarize([...readyEvents(),
      event(6, { sessionId: 'review-a', timestamp: '2026-10-11T12:00:00Z' }),
      event(7, { sessionId: 'review-b', timestamp: '2026-10-14T12:00:00Z' }),
      event(8, { sessionId: 'review-a', timestamp: '2026-10-21T12:00:00Z' })]))
      .toMatchObject({ reviewDueAt: '2026-10-21', reviewStage: 2 });
  });

  it('returns a wrong due review to practice and requires fresh evidence for readiness', () => {
    const events = [...readyEvents(), event(6, { timestamp: '2026-10-11T12:00:00Z', outcome: 'independent_incorrect' })];
    expect(summarize(events)).toMatchObject({ status: 'Practicing', reviewDueAt: null, independentCorrect: 6, eligibleFirstChoices: 7 });
    events.push(event(7, { timestamp: '2026-10-11T12:00:01Z', promptId: 'prompt-6', attemptIndex: 1,
      outcome: 'assisted_correct', firstChoice: false, priorHelp: true }));
    expect(summarize(events).status).toBe('Practicing');
    for (let index = 8; index < 13; index++) events.push(event(index, { sessionId: `fresh-${index}`,
      timestamp: `2026-10-${index < 10 ? '12' : '13'}T12:00:00Z` }));
    expect(summarize(events)).toMatchObject({ status: 'Ready for review', reviewDueAt: '2026-10-14', reviewStage: 0 });
  });
});

describe('target weights and reservations', () => {
  it.each([[0, 6], [6, 6], [7, 3], [20, 3], [21, 1], [50, 1]])('uses the configured recency at age %i', (age, recency) => {
    expect(weightFactors({ ...pool[0], introducedDate: addDays('2026-10-10', -age) }, '2026-10-10').recency).toBe(recency);
  });

  it('applies difficulty, sparse evidence, review-not-due and due factors in order', () => {
    expect(weightFactors(pool[0], '2026-10-10').need).toBe(1.5);
    expect(weightFactors(pool[0], '2026-10-10', summarize([event(0), event(1)])).need).toBe(1);
    const ready = summarize(readyEvents());
    expect(weightFactors(pool[0], '2026-10-10', ready)).toMatchObject({ need: .5, reviewDue: 1, weight: 3 });
    expect(weightFactors(pool[0], '2026-10-11', ready)).toMatchObject({ need: 1, reviewDue: 2, weight: 12 });
    const wrong = summarize([event(0, { outcome: 'independent_incorrect' }), event(1)]);
    expect(weightFactors({ ...pool[0], priority: 'focus' }, '2026-10-10', wrong)).toMatchObject({ priority: 3, need: 2, weight: 36 });
    const recovered = summarize([event(0, { outcome: 'independent_incorrect' }), event(1), event(2), event(3)]);
    expect(weightFactors(pool[0], '2026-10-10', recovered).need).toBe(1);
    expect(weightFactors({ ...pool[0], priority: 'rare' }, '2026-10-10').priority).toBe(.35);
  });

  it('reserves every fifth target for older words while draining introduction coverage', () => {
    const words = pool.map((word, i) => ({ ...word, introducedDate: i === 0 ? '2026-09-01' : '2026-10-10' }));
    const run = scheduler(words, [], new Set());
    const introduced = new Set<string>();
    for (let i = 1; i <= 15; i++) {
      const selected = run.next();
      if (i % 5 === 0) expect(selected.target.id).toBe(words[0].id);
      if (selected.modeled) introduced.add(selected.target.id);
      run.observe(event(i, { contentId: selected.target.id, outcome: 'modeled_completion', firstChoice: false }));
      if (i === 9) expect(introduced.size).toBe(words.length);
    }
  });

  it('avoids two distinct targets with a full pool and relaxes safely for two or one', () => {
    const run = scheduler();
    const choices = Array.from({ length: 100 }, () => run.next().target.id);
    for (let i = 2; i < choices.length; i++) expect(choices.slice(i - 2, i)).not.toContain(choices[i]);
    const two = scheduler(pool.slice(0, 2));
    const pair = Array.from({ length: 10 }, () => two.next().target.id);
    for (let i = 1; i < pair.length; i++) expect(pair[i]).not.toBe(pair[i - 1]);
    const one = scheduler(pool.slice(0, 1));
    for (let i = 0; i < 10; i++) expect(one.next()).toMatchObject({ target: pool[0], modeled: true });
  });

  it('excludes archived/paused targets, introductions and distractors and rejects empty pools', () => {
    const words = pool.map((word, i) => ({ ...word, active: i !== 1, priority: i === 2 ? 'paused' as const : word.priority }));
    const run = scheduler(words, [], new Set());
    for (let i = 0; i < 20; i++) expect([words[1].id, words[2].id]).not.toContain(run.next().target.id);
    expect(decoysFor(words[0], words, true).map(word => word.id)).not.toContain(words[1].id);
    expect(decoysFor(words[0], words, true).map(word => word.id)).not.toContain(words[2].id);
    expect(() => scheduler([]).next()).toThrow('No eligible words');
  });

  it('keeps retries out of the target count and changes weights only after observed evidence', () => {
    const words = [pool[0], pool[1], pool[2], { ...pool[3], introducedDate: '2026-09-01' }];
    const run = scheduler(words);
    run.next();
    for (let i = 0; i < 8; i++) run.observe(event(i, { firstChoice: false, outcome: 'assisted_incorrect', attemptIndex: i }));
    run.next(); run.next(); run.next();
    expect(run.next().target.id).toBe(words[3].id);
    // The draw selects the second equal-weight word, but the first after wrong evidence.
    const equal = scheduler(pool.slice(0, 3), [], undefined, () => .36);
    const difficult = scheduler(pool.slice(0, 3), [event(0, { outcome: 'independent_incorrect' })], undefined, () => .36);
    expect(equal.next().target.id).toBe(pool[1].id);
    expect(difficult.next().target.id).toBe(pool[0].id);
    const observed = scheduler(pool.slice(0, 3), [], undefined, () => .36);
    observed.observe(event(0, { outcome: 'independent_incorrect' }));
    expect(observed.next().target.id).toBe(pool[0].id);
  });

  it('reproduces a seed and updates date-dependent reservations on a later local day', () => {
    const first = scheduler(), second = scheduler();
    expect(Array.from({ length: 25 }, () => first.next())).toEqual(Array.from({ length: 25 }, () => second.next()));
    const words = pool.map((word, i) => ({ ...word, introducedDate: i === 0 ? '2026-10-04' : '2026-10-10' }));
    const run = scheduler(words);
    for (let i = 0; i < 4; i++) run.next();
    expect(run.next('2026-10-11').target.id).toBe(words[0].id);
  });

  it('does not count a decoy exposure as introduction, evidence, or a due review', () => {
    const run = scheduler(pool, [event(0)], new Set());
    const target = run.next();
    const decoy = decoysFor(target.target, pool, true).find(word => word.id !== pool[0].id)!;
    expect(summarize([event(0)].filter(item => item.contentId === decoy.id)).eligibleFirstChoices).toBe(0);
    const remaining = Array.from({ length: 6 }, () => run.next());
    expect(remaining.find(item => item.target.id === decoy.id)?.modeled).toBe(true);
  });
});
