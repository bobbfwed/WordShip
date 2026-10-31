import { describe, expect, it } from 'vitest';
import starter from '../../starter-content.json';
import { newProfile, type Word } from '../storage/repository';
import type { PracticeEvent, ProgressRepository, Session } from './records';
import { CaptureDwell, WordMission, type SpeechMode, type MissionPlan } from './mission';
import { subjectSettings } from './subjects';
import { parseWords, seededRandom, shuffle, wordWeight } from './words';

const words = starter.words.map(word => ({ ...word, priority: 'normal', introducedDate: '2026-10-10', createdAt: '2026-10-10T12:00:00Z' })) as Word[];
const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

function setup(modeled = false, missionMinutes?: number, historyProfileId = 'local-player', plan?: MissionPlan, extraHistory: PracticeEvent[] = []) {
  let time = 0, total = 0, fail = false;
  const events: PracticeEvent[] = [], sessions: Session[] = [], grants = new Set<string>();
  const speech: { mode: SpeechMode; rate?: number }[] = [];
  const repository: ProgressRepository = {
    async savePractice(event, completed) {
      if (fail) throw new Error('Disk unavailable');
      if (!events.some(previous => previous.eventId === event.eventId)) events.push(event);
      if (completed && !grants.has(event.promptId)) { total++; grants.add(event.promptId); }
      return { profileId: 'local-player', lifetimeStars: total };
    },
    async saveSession(session) { sessions.push({ ...session }); },
  };
  const history: PracticeEvent[] = modeled ? [] : words.map(word => ({ contentId: word.id, outcome: 'modeled_completion',
    profileId: historyProfileId, sessionId: 'previous', promptId: word.id, eventId: word.id,
    timestamp: '2026-10-10T12:00:00Z', attemptIndex: 0, firstChoice: false, priorHelp: true,
    deviceId: 'fixture', subject: 'words', phase: 'assist', choice: word.normalizedText,
    replayCount: 0, inputMode: 'precision', activeMs: 0 }));
  const mission = new WordMission(words, { ...newProfile(), missionMinutes }, repository,
    { async play(_word, mode, rate) { speech.push({ mode, rate }); }, cancel() {} }, [...history, ...extraHistory], 0, '2026-10-10', 42, () => time, undefined, plan);
  return { mission, events, sessions, speech, history, fail: (value: boolean) => { fail = value; }, advance: async (delta: number) => { time += delta; mission.tick(); await settle(); } };
}

describe('word mission integrity', () => {
  it('restores per-word difficulty from independent history and ignores duplicate decisions', async () => {
    const history = setup().history.map(event => ({ ...event, firstChoice: true, priorHelp: false, outcome: 'independent_correct' as const }));
    const { mission } = setup(false, undefined, 'local-player', undefined, [...history, ...history.map(event => ({ ...event, eventId: `duplicate-${event.eventId}` }))]);
    await mission.start(); await settle(); expect(mission.snapshot().options).toHaveLength(3);
    const later = setup(false, undefined, 'local-player', undefined, [...history, ...history.map(event => ({ ...event, promptId: `later-${event.promptId}`, eventId: `later-${event.eventId}` }))]);
    await later.mission.start(); await settle(); expect(later.mission.snapshot().options).toHaveLength(4);
  });
  it('expands choices per word across independent successes, while guided completions do not increase difficulty', async () => {
    const { mission, advance, events } = setup(false, undefined, 'local-player', { subjects: ['words'], settings: subjectSettings(), phonics: [], composition: [{ subject: 'words', questions: 30 }] });
    await mission.start(); await settle(); const successes = new Map<string, number>(), sizes = new Set<number>();
    for (let i = 0; i < 30; i++) {
      const state = mission.snapshot(), count = successes.get(state.target!.id) ?? 0;
      expect(state.options.length).toBe(Math.min(4, 2 + count)); sizes.add(state.options.length);
      if (i % 3 === 0) { mission.help(); await settle(); }
      await mission.capture(state.target!.id, 'precision'); await settle();
      if (events.at(-1)!.outcome === 'independent_correct') successes.set(state.target!.id, count + 1);
      await advance(600); await advance(4000);
    }
    await advance(35000); mission.setBossHealth(42); mission.setBossHealth(0); await advance(10000);
    expect([...sizes].sort()).toEqual([2, 3, 4]); expect(mission.snapshot().phase).toBe('ended');
  });
  it('introduces new words alone and only adds taught words as decoys', async () => {
    const { mission, advance } = setup(true, undefined, 'local-player', { subjects: ['words'], settings: subjectSettings(), phonics: [], composition: [{ subject: 'words', questions: 20 }] });
    await mission.start(); await settle(); const taught = new Set<string>();
    for (let i = 0; i < 20; i++) {
      const state = mission.snapshot();
      if (!taught.has(state.target!.id)) expect(state.options).toHaveLength(1);
      expect(state.options.filter(option => option.id !== state.target!.id).every(option => taught.has(option.id))).toBe(true);
      await mission.capture(state.target!.id, 'precision'); taught.add(state.target!.id); await settle(); await advance(600); await advance(4000);
    }
  });
  it('sound introductions are modeled and revisit as independent sound evidence after intervening sounds', async () => {
    const phonics = starter.proposedPhonicsItems.slice(0, 3).map(sound => ({ id: sound.id, soundId: sound.soundId, parentLabel: sound.parentLabel,
      allowedGraphemes: sound.allowedGraphemes, enabled: true, approved: true, audioRef: `clip-${sound.id}` }));
    const { mission, advance, events } = setup(false, undefined, 'local-player', { subjects: ['phonics'], settings: subjectSettings(), phonics, composition: [{ subject: 'phonics', questions: 6 }] });
    await mission.start(); await settle();
    for (let i = 0; i < 3; i++) { expect(mission.snapshot()).toMatchObject({ subject: 'phonics', modeled: true, revealed: true, assisted: true }); await mission.capture(mission.snapshot().target!.id, 'precision'); await settle(); await advance(600); await advance(4000); }
    expect(mission.snapshot()).toMatchObject({ subject: 'phonics', modeled: false, revealed: false, assisted: false }); expect(mission.snapshot().options).toHaveLength(2);
    await mission.capture(mission.snapshot().target!.id, 'precision'); expect(events.map(event => event.outcome)).toEqual(['modeled_completion', 'modeled_completion', 'modeled_completion', 'independent_correct']);
    expect(events.every(event => event.subject === 'phonics')).toBe(true);
  });
  it('switches subjects only after resolving the current question, never partway through it', async () => {
    const { mission, advance, events } = setup(false, undefined, 'local-player', { subjects: ['words', 'math'], settings: subjectSettings(), phonics: [], composition: [{ subject: 'words', questions: 1 }, { subject: 'math', questions: 2 }] });
    await mission.start(); await settle(); const initial = mission.snapshot();
    await advance(150000); expect(mission.snapshot().target!.id).toBe(initial.target!.id); expect(mission.snapshot().subject).toBe('words');
    await mission.capture(initial.target!.id, 'precision'); await settle(); await advance(600); await advance(4000);
    expect(mission.snapshot()).toMatchObject({ subject: 'math', phase: 'choice', revealed: false, modeled: false });
    expect(mission.snapshot().instruction).toMatch(/^\d+ [−+] \d+ = \?$/);
    await mission.capture(mission.snapshot().target!.id, 'precision'); expect(events.map(event => event.subject)).toEqual(['words', 'math']);
  });
  it('math Help retains the first mistake and pauses timing without inflating independent evidence', async () => {
    const { mission, advance, events } = setup(false, undefined, 'local-player', { subjects: ['math'], settings: { ...subjectSettings(), mathMax: 5, mathVisuals: false }, phonics: [] });
    await mission.start(); await settle(); mission.replay(); await settle(); expect(mission.snapshot().assisted).toBe(false);
    const wrong = mission.snapshot().options.find(option => option.id !== mission.snapshot().target!.id)!;
    await mission.capture(wrong.id, 'touch'); await settle(); mission.help(); await settle(); const before = mission.snapshot().activeMs;
    await advance(15000); expect(mission.snapshot()).toMatchObject({ revealed: true, assisted: true, activeMs: before });
    await mission.capture(mission.snapshot().target!.id, 'touch'); expect(events.map(event => [event.subject, event.outcome, event.firstChoice])).toEqual([['math', 'independent_incorrect', true], ['math', 'assisted_correct', false]]);
    expect(mission.snapshot().stars).toBe(1);
  });
  it.each(['nova', 'shield', 'slow', 'magnet'] as const)('queues %s until choices are resolved, preserves answer pods and uses temporary active time', async ability => {
    const { mission, advance, events } = setup(false, undefined, 'local-player', { subjects: ['math'], settings: { ...subjectSettings(), mathVisuals: false }, phonics: [], ability, composition: [{ subject: 'math', questions: 6 }] });
    await mission.start(); await settle();
    for (let i = 0; i < 3; i++) { await mission.capture(mission.snapshot().target!.id, 'precision'); await settle(); await advance(600); await advance(4000); }
    expect(mission.snapshot().power).toBe(3); const options = mission.snapshot().options;
    mission.power(); expect(mission.snapshot()).toMatchObject({ queuedPower: true, effect: null, nova: 0, options });
    const wrong = options.find(option => option.id !== mission.snapshot().target!.id)!;
    await mission.capture(wrong.id, 'precision'); await settle(); expect(mission.snapshot().shields).toBe(2);
    await mission.capture(mission.snapshot().target!.id, 'precision'); await settle(); await advance(600);
    expect(mission.snapshot()).toMatchObject({ phase: 'burst', power: 0, queuedPower: false, effect: ability === 'nova' ? 'pulse.nova-burst' : ability, nova: ability === 'nova' ? 1 : 0 });
    const shields = mission.snapshot().shields; mission.combatHit(); expect(mission.snapshot().shields).toBe(ability === 'shield' ? shields : shields - 1);
    expect(mission.snapshot().combatDamageCount).toBe(ability === 'shield' ? 0 : 1);
    await advance(4000); expect(mission.snapshot().phase).toBe('choice');
    const beforeWrong = mission.snapshot().shields, newWrong = mission.snapshot().options.find(option => option.id !== mission.snapshot().target!.id)!;
    await mission.capture(newWrong.id, 'precision'); await settle(); expect(mission.snapshot().shields).toBe(beforeWrong - 1);
    expect(events.at(-1)).toMatchObject({ outcome: 'independent_incorrect', firstChoice: true, priorHelp: false });
    mission.pause('background', true); await advance(10000); expect(mission.snapshot().effect).toBe(ability === 'nova' ? 'pulse.nova-burst' : ability);
    mission.pause('background', false); await advance(6000); expect(mission.snapshot().effect).toBeNull();
    expect(events.filter(event => event.firstChoice && event.priorHelp)).toHaveLength(0); expect(mission.snapshot().stars).toBe(4);
  });
  it('slows teaching, Replay, Help and corrections while keeping ordinary prompts and confirmations normal', async () => {
    const teaching = setup(true); await teaching.mission.start(); await settle();
    expect(teaching.speech.at(-1)).toEqual({ mode: 'model', rate: .75 });
    const { mission, speech, events } = setup(); await mission.start(); await settle();
    expect(speech.at(-1)).toEqual({ mode: 'prompt', rate: 1 });
    const options = mission.snapshot().options;
    mission.replay(); await settle();
    expect(speech.at(-1)).toEqual({ mode: 'prompt', rate: .75 });
    expect(mission.snapshot()).toMatchObject({ revealed: false, assisted: false, options });
    const wrong = options.find(word => word.id !== mission.snapshot().target!.id)!;
    await mission.capture(wrong.id, 'precision'); await settle();
    expect(speech.at(-1)).toEqual({ mode: 'correction', rate: .75 });
    mission.help(); await settle();
    expect(speech.at(-1)).toEqual({ mode: 'model', rate: .75 });
    expect(mission.snapshot()).toMatchObject({ revealed: true, assisted: true });
    await mission.capture(mission.snapshot().target!.id, 'precision'); await settle();
    expect(speech.at(-1)).toEqual({ mode: 'confirmation', rate: 1 });
    mission.replay(); await settle();
    expect(speech.at(-1)).toEqual({ mode: 'confirmation', rate: .75 });
    expect(events.map(event => event.outcome)).toEqual(['independent_incorrect', 'assisted_correct']);
  });

  it('keeps the slower Replay rate when interrupted speech resumes', async () => {
    const { mission, speech } = setup(); await mission.start(); await settle();
    mission.replay(); mission.pause('background', true);
    await settle(); mission.pause('background', false); await settle();
    expect(speech.slice(-2)).toEqual([{ mode: 'prompt', rate: .75 }, { mode: 'prompt', rate: .75 }]);
    expect(mission.snapshot().revealed).toBe(false);
  });
  it('keeps another profile\'s history out of introductions and review evidence', async () => {
    const { mission } = setup(false, undefined, 'other-player');
    await mission.start(); await settle();
    expect(mission.snapshot().modeled).toBe(true);
    expect(mission.snapshot().options).toHaveLength(1);
  });
  it('excludes page speech time without changing evidence or revealing the target', async () => {
    const { mission, events, advance } = setup(); await mission.start(); await settle();
    const choices = mission.snapshot().options.map(word => word.id);
    expect(mission.snapshot().revealed).toBe(false);
    expect(mission.snapshot().phase).toBe('choice');
    expect(mission.snapshot().options.map(word => word.id)).toEqual(choices);
    const activeMs = mission.snapshot().activeMs;
    mission.pause('page-speech', true); await advance(15000);
    expect(mission.snapshot().activeMs).toBe(activeMs);
    mission.pause('user', true); mission.pause('page-speech', false);
    expect(mission.snapshot().paused).toBe(true);
    mission.pause('user', false);
    await mission.capture(mission.snapshot().target!.id, 'precision');
    expect(events[0].outcome).toBe('independent_correct');
    expect(events[0].firstChoice).toBe(true); expect(events[0].priorHelp).toBe(false);
  });
  it('preserves first wrong evidence, caps question damage, and rewards guided completion once', async () => {
    const { mission, events } = setup(); await mission.start(); await settle();
    const wrong = mission.snapshot().options.find(word => word.id !== mission.snapshot().target!.id)!;
    await mission.capture(wrong.id, 'keyboard'); await settle();
    expect(mission.snapshot().shields).toBe(2);
    await mission.capture(wrong.id, 'keyboard'); await settle();
    expect(mission.snapshot().shields).toBe(2);
    expect(mission.snapshot().revealed).toBe(true);
    await Promise.all([mission.capture(mission.snapshot().target!.id, 'precision'), mission.capture(mission.snapshot().target!.id, 'precision')]);
    expect(events.map(event => event.outcome)).toEqual(['independent_incorrect', 'assisted_incorrect', 'assisted_correct']);
    expect(events[0].firstChoice).toBe(true);
    expect(events[2].priorHelp).toBe(true);
    expect(mission.snapshot().stars).toBe(1);
    expect(mission.snapshot().shields).toBe(3);
    expect(mission.snapshot().combatDamageCount).toBe(0);
  });

  it('signals only accepted enemy damage, including the zero-shield rescue hit', async () => {
    const { mission, advance } = setup(); await mission.start(); await settle();
    await mission.capture(mission.snapshot().options.find(option => option.id !== mission.snapshot().target!.id)!.id, 'touch');
    await settle();
    expect(mission.snapshot()).toMatchObject({ shields: 2, combatDamageCount: 0 });
    await mission.capture(mission.snapshot().target!.id, 'touch'); await settle(); await advance(600);
    mission.combatHit();
    expect(mission.snapshot()).toMatchObject({ shields: 2, combatDamageCount: 1, phase: 'burst' });
    mission.combatHit(); // cooldown hit is a no-op
    expect(mission.snapshot().combatDamageCount).toBe(1);
    mission.pause('background', true); mission.combatHit();
    expect(mission.snapshot().combatDamageCount).toBe(1);
    mission.pause('background', false);
    await advance(1500); mission.combatHit();
    expect(mission.snapshot()).toMatchObject({ shields: 1, combatDamageCount: 2, phase: 'burst' });
  });

  it('does not turn help into independent evidence and does not stop supportive capture', async () => {
    const { mission, events, advance } = setup(); await mission.start(); await settle();
    mission.help(); await settle();
    const time = mission.snapshot().activeMs;
    await advance(15000);
    expect(mission.snapshot().activeMs).toBe(time);
    expect(mission.inputEnabled).toBe(true);
    await mission.capture(mission.snapshot().target!.id, 'touch');
    expect(events[0].outcome).toBe('assisted_correct');
    expect(events[0].firstChoice).toBe(false);
  });

  it('keeps replay independent and records it', async () => {
    const { mission, events } = setup(); await mission.start(); await settle();
    mission.replay(); await settle();
    await mission.capture(mission.snapshot().target!.id, 'touch');
    expect(events[0].outcome).toBe('independent_correct'); expect(events[0].replayCount).toBe(1);
  });

  it('waits beyond the old time limit and never scores an unresolved target wrong', async () => {
    const { mission, events, sessions, advance } = setup(); await mission.start(); await settle();
    expect(mission.snapshot().totalQuestions).toBe(6);
    await advance(600000); expect(mission.snapshot().phase).toBe('choice');
    await mission.end(); await settle();
    expect(events[0].outcome).toBe('user_skipped');
    expect(events[0].firstChoice).toBe(false); expect(mission.snapshot().stars).toBe(0);
    expect(sessions.at(-1)!.activeDurationMs).toBe(600000);
    expect(sessions.at(-1)!.plannedQuestionCount).toBe(6);
    expect(sessions.at(-1)!.plannedDurationMs).toBeUndefined();
  });

  it.each([1, 2, 4, 5])('ignores the legacy %i-minute preference and lands after every configured question', async minutes => {
    const { mission, sessions, advance } = setup(false, minutes);
    await mission.start(); await settle();
    await advance(minutes * 60000); expect(mission.snapshot().phase).toBe('choice');
    for (let i = 0; i < 6; i++) {
      await mission.capture(mission.snapshot().target!.id, 'precision'); await settle(); await advance(600); await advance(4000);
    }
    await advance(35000); mission.setBossHealth(42); mission.setBossHealth(0); await advance(10000);
    expect(mission.snapshot()).toMatchObject({ phase: 'ended', endReason: 'questions_complete', completedQuestions: 6, totalQuestions: 6, stars: 6 });
    expect(sessions.at(-1)!.completedPromptCount).toBe(6);
    expect(sessions.at(-1)!.plannedQuestionCount).toBe(6);
  });

  it('records visible counting aids as assisted, including the first wrong choice', async () => {
    const { mission, events } = setup(false, undefined, 'local-player', { subjects: ['math'], settings: subjectSettings(), phonics: [] });
    await mission.start(); await settle(); expect(mission.snapshot().options).toHaveLength(4);
    const wrong = mission.snapshot().options.find(option => option.id !== mission.snapshot().target!.id)!;
    await mission.capture(wrong.id, 'precision'); await settle();
    expect(mission.snapshot().completedQuestions).toBe(0);
    await mission.capture(mission.snapshot().target!.id, 'precision');
    expect(events.map(event => [event.outcome, event.firstChoice])).toEqual([['assisted_incorrect', false], ['assisted_correct', false]]);
  });

  it('excludes overlapping pauses and refuses captures while backgrounded', async () => {
    const { mission, events, advance } = setup(); await mission.start(); await settle();
    mission.pause('user', true); mission.pause('background', true); mission.pause('user', false);
    await advance(300000);
    await mission.capture(mission.snapshot().target!.id, 'touch');
    expect(events).toHaveLength(0); expect(mission.snapshot().activeMs).toBe(0);
    mission.pause('background', false); await advance(1000);
    expect(mission.snapshot().activeMs).toBe(1000);
  });

  it('retains a failed write, freezes input, and retries the same event without another star', async () => {
    const { mission, events, fail } = setup(); await mission.start(); await settle();
    fail(true); await mission.capture(mission.snapshot().target!.id, 'touch');
    expect(mission.snapshot().saveError).not.toBe(''); expect(mission.inputEnabled).toBe(false);
    fail(false); await mission.retrySave(); await mission.retrySave();
    expect(events).toHaveLength(1); expect(mission.snapshot().stars).toBe(1);
  });

  it('models new words without creating independent first-choice evidence', async () => {
    const { mission, events } = setup(true); await mission.start(); await settle();
    expect(mission.snapshot().options).toHaveLength(1);
    await mission.capture(mission.snapshot().target!.id, 'precision');
    expect(events[0].outcome).toBe('modeled_completion'); expect(events[0].firstChoice).toBe(false);
  });

  it('rescues the ship without replacing a completed prompt or removing stars', async () => {
    const { mission, advance, events } = setup(); await mission.start(); await settle();
    await mission.capture(mission.snapshot().target!.id, 'touch'); await settle(); await advance(600);
    mission.combatHit(); mission.combatHit(); expect(mission.snapshot().shields).toBe(2);
    await advance(1500); mission.combatHit(); await advance(2500);
    await mission.capture(mission.snapshot().target!.id, 'touch'); await settle(); await advance(600);
    const prompt = mission.snapshot().promptId;
    mission.combatHit(); await advance(1500); mission.combatHit();
    expect(mission.snapshot()).toMatchObject({ phase: 'rescue', shields: 0, combatDamageCount: 4 });
    await advance(1400);
    expect(mission.snapshot().shields).toBe(3);
    expect(mission.snapshot().promptId).toBe(prompt);
    expect(mission.snapshot().stars).toBe(2);
    expect(events[0].outcome).toBe('independent_correct');
    await mission.end(); expect(events).toHaveLength(2);
  });

  it('queues a full power meter during a question without changing its options', async () => {
    const { mission, advance } = setup(); await mission.start(); await settle();
    for (let i = 0; i < 3; i++) {
      await mission.capture(mission.snapshot().target!.id, 'touch'); await settle();
      await advance(600); await advance(4000);
    }
    const options = mission.snapshot().options;
    mission.power();
    expect(mission.snapshot().queuedPower).toBe(true);
    expect(mission.snapshot().nova).toBe(0);
    expect(mission.snapshot().options).toEqual(options);
    await mission.capture(mission.snapshot().target!.id, 'touch'); await settle(); await advance(600);
    expect(mission.snapshot().nova).toBe(1); expect(mission.snapshot().power).toBe(0);
  });

  it('uses the four-second default burst and excludes paused time from its expiry', async () => {
    const { mission, advance } = setup(false, undefined, 'local-player', { subjects: ['words'], settings: subjectSettings(), phonics: [] });
    await mission.start(); await settle();
    await mission.capture(mission.snapshot().target!.id, 'touch'); await settle(); await advance(600);
    expect(mission.snapshot().phase).toBe('burst');
    mission.pause('background', true); await advance(5000);
    expect(mission.snapshot().phase).toBe('burst');
    mission.pause('background', false); await advance(3999);
    expect(mission.snapshot().phase).toBe('burst');
    await advance(1); expect(mission.snapshot().phase).toBe('choice');
  });
});

describe('content and capture', () => {
  it('parses words without turning a sentence, markup, or repeated entries into extra content', () => {
    const parsed = parseWords('Class, black, plug;what\tput\nrug\nkids\nblack\nhello world\n<script>\nabcdefghijklmn');
    expect(parsed.accepted).toHaveLength(7); expect(parsed.rejected).toHaveLength(3);
  });
  it('starts with the required 6:1 new/old recency weight and respects priority/archive', () => {
    expect(wordWeight(words[0], '2026-10-10') / wordWeight({ ...words[0], introducedDate: '2026-09-01' }, '2026-10-10')).toBe(6);
    expect(wordWeight({ ...words[0], priority: 'paused' }, '2026-10-10')).toBe(0);
    expect(wordWeight({ ...words[0], active: false }, '2026-10-10')).toBe(0);
  });
  it('reproduces option lanes from a seed', () => { expect(shuffle(words, seededRandom(100))).toEqual(shuffle(words, seededRandom(100))); });
  it('requires 200 ms continuous overlap and clears a glancing capture', () => {
    const dwell = new CaptureDwell();
    expect(dwell.update('a', 150)).toBeNull(); dwell.update(null, 10);
    expect(dwell.update('a', 150)).toBeNull(); expect(dwell.update('a', 50)).toBe('a');
    expect(dwell.update(null, 1000)).toBeNull();
  });
});


describe('final mission battle', () => {
  it('keeps the final fight active until the boss is defeated, protects pauses and grants collection time', async () => {
    const f = setup(false, undefined, 'local-player', { subjects: ['words'], settings: subjectSettings(), phonics: [], composition: [{ subject: 'words', questions: 1 }] });
    await f.mission.start(); await settle(); await f.mission.capture(f.mission.snapshot().target!.id, 'precision'); await f.advance(600);
    expect(f.mission.snapshot().finalBattle?.stage).toBe('waves');
    f.mission.pause('background', true); await f.advance(100000);
    expect(f.mission.snapshot().finalBattle?.elapsedMs).toBe(0);
    f.mission.pause('background', false); await f.advance(100000);
    expect(f.mission.snapshot()).toMatchObject({ phase: 'burst', finalBattle: { stage: 'boss' }, stars: 1 });
    f.mission.setBossHealth(42); f.mission.setBossHealth(17);
    f.mission.pause('user', true); f.mission.setBossHealth(0); await f.advance(10000);
    expect(f.mission.snapshot().finalBattle?.bossHealth).toBe(17);
    f.mission.pause('user', false);
    for (let i = 0; i < 3; i++) { await f.advance(1501); f.mission.combatHit(); }
    const beforeRescue = f.mission.snapshot().finalBattle!.elapsedMs;
    expect(f.mission.snapshot().phase).toBe('rescue');
    await f.advance(1400); await f.advance(0);
    expect(f.mission.snapshot()).toMatchObject({ phase: 'burst', finalBattle: { bossHealth: 17, elapsedMs: beforeRescue } });
    f.mission.setBossHealth(0); await f.advance(9999);
    expect(f.mission.snapshot()).toMatchObject({ phase: 'burst', finalBattle: { stage: 'collect' } });
    f.mission.setSalvagePending(true); await f.advance(1);
    expect(f.mission.snapshot().phase).toBe('burst');
    f.mission.setSalvagePending(false); await settle();
    expect(f.mission.snapshot()).toMatchObject({ phase: 'ended', endReason: 'questions_complete', stars: 1 });
    expect(f.events).toHaveLength(1);
  });
});
