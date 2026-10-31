import { describe, expect, it, vi } from 'vitest';
import starter from '../../starter-content.json';
import { newProfile, type Word } from '../storage/repository';
import { WordMission, type MissionPlan, type SpeechMode } from './mission';
import type { PracticeEvent, ProgressRepository, Session } from './records';
import { subjectSettings } from './subjects';
import { newSpelling, spellingCharacter } from './spelling';
import { summarizeSessionEvents } from './sessionReports';
import { summarizePractice } from './review';

const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
const word = (text = 'rug'): Word => ({ ...starter.words[5], id: `spelling-${text}`, profileId: 'local-player',
  normalizedText: text, displayText: text, priority: 'normal', introducedDate: '2026-10-10', createdAt: '2026-10-10T12:00:00Z' });

function fixture(options: { text?: string; holdAudio?: boolean; composition?: MissionPlan['composition']; history?: PracticeEvent[]; combatBurstMs?: number } = {}) {
  let time = 0, holdAudio = Boolean(options.holdAudio), fail = false, holdWrite = false, releaseWrite: (() => void) | undefined;
  const pendingAudio: Array<{ resolve: () => void; reject: (error: Error) => void }> = [];
  const events: PracticeEvent[] = [], sessions: Session[] = [], grants = new Set<string>();
  const speeches: Array<{ mode: SpeechMode; rate?: number }> = [];
  const repository: ProgressRepository = {
    async saveSession(session) { sessions.push({ ...session }); },
    async savePractice(event, completed) {
      if (fail) throw new Error('Storage unavailable');
      if (holdWrite) await new Promise<void>(resolve => { releaseWrite = resolve; });
      if (!events.some(previous => previous.eventId === event.eventId)) events.push(event);
      if (completed) grants.add(event.promptId);
      return { profileId: event.profileId, lifetimeStars: grants.size };
    },
  };
  const error = vi.fn(), target = word(options.text), settings = subjectSettings(); settings.enabled.spelling = true;
  const composition = options.composition ?? [{ subject: 'spelling', questions: 1 }];
  const mission = new WordMission([target], newProfile(), repository, {
    play(_target, mode, rate) { speeches.push({ mode, rate }); return holdAudio ? new Promise<void>((resolve, reject) => pendingAudio.push({ resolve, reject })) : Promise.resolve(); },
    cancel() { for (const pending of pendingAudio.splice(0)) pending.reject(new Error('Interrupted')); }, spellingError: error,
  }, options.history ?? [], 0, '2026-10-10', 42, () => time, () => new Date('2026-10-11T12:00:00Z'),
  { subjects: [...new Set(composition.map(block => block.subject))], composition, settings, phonics: [], combatBurstMs: options.combatBurstMs });
  return { mission, target, events, grants, sessions, speeches, error,
    advance: async (ms: number) => { time += ms; mission.tick(); await settle(); },
    releaseAudio: async () => { pendingAudio.shift()?.resolve(); await settle(); },
    holdAudio: (value: boolean) => { holdAudio = value; }, fail: (value: boolean) => { fail = value; },
    holdWrite: () => { holdWrite = true; }, releaseWrite: async () => { holdWrite = false; releaseWrite?.(); await settle(); } };
}

async function start(f: ReturnType<typeof fixture>) { await f.mission.start(); await settle(); }
async function type(f: ReturnType<typeof fixture>, value: string) { for (const character of value) await f.mission.typeSpelling(character); await settle(); }

describe('keyboard spelling', () => {
  it.each(['rug', 'class', "can't", 'watermelons'])('allows 25 seconds for the first letter regardless of word length for %s', text => {
    expect(newSpelling(text)).toMatchObject({ correctPrefix: '', timeLimitMs: 25000, remainingMs: 25000, mistakes: 0, timeouts: 0 });
  });

  it('normalizes capitals and apostrophes and rejects nonletters and bulk words', () => {
    expect(spellingCharacter('R')).toBe('r'); expect(spellingCharacter('’')).toBe("'"); expect(spellingCharacter('-')).toBe('-');
    for (const key of ['rug', 'Enter', 'Shift', '1', ' ', 'é']) expect(spellingCharacter(key)).toBeUndefined();
  });

  it('starts after the prompt and stops at the exact input deadline, retaining letters without rewards', async () => {
    const f = fixture({ holdAudio: true }); await start(f); await f.advance(60000);
    await f.mission.typeSpelling('r'); expect(f.mission.snapshot()).toMatchObject({ phase: 'announce', revealed: false, spelling: { correctPrefix: '', remainingMs: 25000 } });
    await f.releaseAudio(); await type(f, 'r'); await f.advance(14999);
    expect(f.mission.snapshot()).toMatchObject({ phase: 'choice', spelling: { correctPrefix: 'r', remainingMs: 1 } });
    await f.advance(1); await type(f, 'ug'); await f.advance(60000);
    expect(f.mission.snapshot()).toMatchObject({ phase: 'spelling-timeout', stars: 0, completedQuestions: 0, shields: 3, spelling: { correctPrefix: 'r', timedOut: true, timeouts: 1 } });
    expect(f.events.map(event => event.outcome)).toEqual(['timed_out']); expect(f.events[0].firstChoice).toBe(false); expect(f.grants.size).toBe(0);
    f.holdAudio(false); f.mission.retrySpelling(); await settle();
    expect(f.mission.snapshot()).toMatchObject({ phase: 'choice', assisted: true, spelling: { correctPrefix: 'r', remainingMs: 15000 } });
    await type(f, 'ug'); expect(f.events.map(event => event.outcome)).toEqual(['timed_out', 'assisted_correct']); expect(f.grants.size).toBe(1);
  });

  it('keeps correct letters after errors and records first failure separately from supported completion', async () => {
    const f = fixture(); await start(f); await type(f, 'R'); await type(f, 'x'); await type(f, 'q');
    expect(f.mission.snapshot()).toMatchObject({ revealed: false, shields: 3, stars: 0, spelling: { correctPrefix: 'r', mistakes: 2, lastMistake: 'q' } });
    expect(f.error).toHaveBeenCalledTimes(2); await type(f, 'ug');
    expect(f.events.map(event => [event.outcome, event.choice, event.firstChoice])).toEqual([
      ['independent_incorrect', 'rx', true], ['assisted_incorrect', 'rq', false], ['assisted_correct', 'rug', false],
    ]);
    expect(f.events.at(-1)?.spelling).toMatchObject({ correctPrefix: 'rug', mistakes: 2, timeouts: 0 });
    await type(f, 'rug'); await f.mission.capture(f.target.id, 'precision'); expect(f.grants.size).toBe(1);
  });

  it('resets after correct and incorrect letter presses, but ignores navigation and Backspace for timing', async () => {
    const f = fixture(); await start(f); await f.advance(24999);
    expect(f.mission.snapshot().spelling?.remainingMs).toBe(1);
    await type(f, 'r'); expect(f.mission.snapshot().spelling).toMatchObject({ timeLimitMs: 15000, remainingMs: 15000 });
    await f.advance(14999); await type(f, 'x');
    expect(f.mission.snapshot().spelling).toMatchObject({ correctPrefix: 'r', remainingMs: 15000, mistakes: 1 });
    await f.advance(14999); await type(f, 'u');
    expect(f.mission.snapshot().spelling).toMatchObject({ correctPrefix: 'ru', remainingMs: 15000 });
    await f.advance(1000); await f.mission.typeSpelling('Backspace'); await f.mission.typeSpelling('Shift'); await f.mission.typeSpelling('ArrowLeft');
    expect(f.mission.snapshot().spelling).toMatchObject({ correctPrefix: 'r', remainingMs: 14000 });
    await type(f, 'ug'); expect(f.grants.size).toBe(1); expect(f.events.at(-1)?.outcome).toBe('assisted_correct');
  });

  it('expires the first-letter allowance at 25 seconds and grants it again on a retry with no letters', async () => {
    const f = fixture(); await start(f); await f.advance(24999); expect(f.events).toHaveLength(0);
    await f.advance(1); expect(f.events[0].outcome).toBe('timed_out');
    f.mission.retrySpelling(); await settle();
    expect(f.mission.snapshot().spelling).toMatchObject({ correctPrefix: '', remainingMs: 25000, timeouts: 1 });
  });

  it.each([4000, 9000])('adds exactly two seconds to a %i ms spelling combat burst, excluding pauses', async combatBurstMs => {
    const f = fixture({ combatBurstMs, composition: [{ subject: 'spelling', questions: 2 }] }); await start(f); await type(f, 'rug'); await f.advance(600);
    await f.advance(combatBurstMs + 1999); expect(f.mission.snapshot().phase).toBe('burst');
    f.mission.pause('user', true); await f.advance(60000); expect(f.mission.snapshot().phase).toBe('burst');
    f.mission.pause('user', false); await f.advance(1); expect(f.mission.snapshot().phase).toBe('choice');
  });

  it('supports Backspace and punctuation without counting accepted letters as rewards', async () => {
    const f = fixture({ text: "can't" }); await start(f); await type(f, 'CA'); await f.mission.typeSpelling('Backspace');
    await f.mission.typeSpelling("can't"); expect(f.mission.snapshot().spelling?.correctPrefix).toBe('c'); expect(f.events).toHaveLength(0);
    await type(f, "an’t"); expect(f.events[0]).toMatchObject({ outcome: 'independent_correct', choice: "can't", inputMode: 'keyboard' }); expect(f.grants.size).toBe(1);
  });

  it.each(['user', 'background', 'focus', 'page-speech', 'layout'])('excludes %s pauses and rejects typing during them', async reason => {
    const f = fixture(); await start(f); await f.advance(1000); f.mission.pause(reason, true); await f.advance(60000); await type(f, 'r');
    expect(f.mission.snapshot().spelling).toMatchObject({ correctPrefix: '', remainingMs: 24000 });
    f.mission.pause(reason, false); await f.advance(1000); expect(f.mission.snapshot().spelling?.remainingMs).toBe(23000);
  });

  it('pauses for Replay without resetting the budget, showing the answer or changing independent evidence', async () => {
    const f = fixture(); await start(f); await f.advance(2000); await type(f, 'r');
    f.holdAudio(true); f.mission.replay(); await f.advance(60000); expect(f.mission.snapshot()).toMatchObject({ phase: 'announce', revealed: false, assisted: false, spelling: { remainingMs: 15000 } });
    await f.releaseAudio(); await f.advance(1000); f.holdAudio(false); await type(f, 'ug');
    expect(f.events[0]).toMatchObject({ outcome: 'independent_correct', replayCount: 1, priorHelp: false }); expect(f.speeches[1]).toEqual({ mode: 'prompt', rate: .75 });
  });

  it('restarts an interrupted prompt without charging its input budget or accepting early typing', async () => {
    const f = fixture({ holdAudio: true }); await start(f); await f.advance(5000);
    f.mission.pause('background', true); await f.advance(60000); f.mission.pause('background', false); await f.advance(5000);
    await type(f, 'rug'); expect(f.mission.snapshot()).toMatchObject({ phase: 'announce', spelling: { correctPrefix: '', remainingMs: 25000 } });
    await f.releaseAudio(); f.holdAudio(false); await type(f, 'rug');
    expect(f.events[0]).toMatchObject({ outcome: 'independent_correct', spelling: { mistakes: 0, timeouts: 0 } });
    expect(f.speeches.slice(0, 2)).toEqual([{ mode: 'prompt', rate: 1 }, { mode: 'prompt', rate: 1 }]);
  });

  it('excludes Help audio but limits copy-practice input and keeps it separate from independent success', async () => {
    const f = fixture(); await start(f); await f.advance(1000); f.holdAudio(true); f.mission.help(); await f.advance(60000);
    expect(f.mission.snapshot()).toMatchObject({ revealed: true, assisted: true, spelling: { remainingMs: 24000 } });
    await f.releaseAudio(); await type(f, 'r'); await f.advance(15000); expect(f.events[0].outcome).toBe('timed_out');
    f.holdAudio(false); f.mission.retrySpelling(); await settle(); await type(f, 'ug'); expect(f.events.at(-1)?.outcome).toBe('modeled_completion');
  });

  it('freezes input time during delayed writes and resumes with the remaining budget', async () => {
    const f = fixture(); await start(f); await f.advance(2000); f.holdWrite(); const pending = f.mission.typeSpelling('x');
    await f.advance(60000); expect(f.mission.snapshot()).toMatchObject({ phase: 'saving', stars: 0 });
    await f.releaseWrite(); await pending; await f.advance(1000); expect(f.mission.snapshot().spelling?.remainingMs).toBe(14000);
  });

  it('retries the same failed completed-word event and finishes without duplicating a reward', async () => {
    const f = fixture(); await start(f); await type(f, 'ru'); f.fail(true); await type(f, 'g');
    expect(f.mission.snapshot()).toMatchObject({ phase: 'saving', stars: 0, spelling: { correctPrefix: 'rug' } }); expect(f.mission.snapshot().saveError).toContain('Retry saving');
    await f.advance(60000); await f.mission.end('finish_now'); f.fail(false); await f.mission.retrySave(); await settle();
    expect(f.mission.snapshot()).toMatchObject({ phase: 'ended', stars: 1, endReason: 'finish_now' }); expect(f.events).toHaveLength(1); expect(f.grants.size).toBe(1);
    await f.mission.retrySave(); expect(f.events).toHaveLength(1);
  });

  it('preserves a partial early exit as unanswered without a reward', async () => {
    const f = fixture(); await start(f); await type(f, 'ru'); await f.mission.end('finish_now');
    expect(f.events[0]).toMatchObject({ outcome: 'user_skipped', firstChoice: false, choice: null, spelling: { correctPrefix: 'ru' } }); expect(f.grants.size).toBe(0);
  });

  it('runs spelling in ordered mixed missions and clears its state at each new question', async () => {
    const f = fixture({ composition: [{ subject: 'words', questions: 1 }, { subject: 'spelling', questions: 1 }, { subject: 'math', questions: 1 }, { subject: 'spelling', questions: 1 }] });
    await start(f); await f.mission.capture(f.mission.snapshot().target!.id, 'precision'); await f.advance(600); await f.advance(4000);
    expect(f.mission.snapshot()).toMatchObject({ subject: 'spelling', revealed: false, modeled: false, spelling: { correctPrefix: '', remainingMs: 25000 } });
    await f.mission.capture(f.target.id, 'precision'); expect(f.grants.size).toBe(1); await type(f, 'rug'); await f.advance(600); await f.advance(6000);
    expect(f.mission.snapshot().subject).toBe('math'); expect(f.mission.snapshot().spelling).toBeUndefined();
    await f.mission.capture(f.mission.snapshot().target!.id, 'precision'); await f.advance(600); await f.advance(4000);
    expect(f.mission.snapshot().spelling).toMatchObject({ correctPrefix: '', remainingMs: 25000, mistakes: 0, timeouts: 0 });
    await type(f, 'rug'); await f.advance(600); await f.advance(35000); f.mission.setBossHealth(42); f.mission.setBossHealth(0); await f.advance(10000); expect(f.mission.snapshot()).toMatchObject({ phase: 'ended', stars: 4, completedQuestions: 4 });
    expect(f.events.map(event => event.subject)).toEqual(['words', 'spelling', 'math', 'spelling']);
    const spelling = f.events.filter(event => event.subject === 'spelling'); expect(summarizePractice(f.events.filter(event => event.subject === 'words'), 'UTC').independentCorrect).toBe(0);
    expect(summarizeSessionEvents(spelling, f.events)).toMatchObject({ spelledWords: 2, newWords: 0, reinforced: 0, spellingMistakes: 0, spellingTimeouts: 0 });
  });
});
