import { describe, expect, it } from 'vitest';
import starter from '../../starter-content.json';
import { mathFacts, mathChallenge, soundChallenge, validatePhonics, type PhonicsItem } from './challenges';
import { combatBurstDuration, missionComposition, missionEstimate, questionSequence, selectedSubjects, subjectSettings, validComposition } from './subjects';
import { seededRandom } from './words';

export const soundFixtures: PhonicsItem[] = starter.proposedPhonicsItems.map(item => ({ id: item.id, soundId: item.soundId,
  parentLabel: item.parentLabel, allowedGraphemes: item.allowedGraphemes, enabled: true, approved: true, audioRef: `clip-${item.id}` }));
describe('subject challenges', () => {
  it.each([5, 10] as const)('generates the entire bounded ordered domain including zero at max %i', max => {
    for (const operation of ['addition', 'subtraction'] as const) {
      const facts = mathFacts(max, operation); expect(facts).toHaveLength((max + 1) * (max + 2) / 2);
      expect(new Set(facts.map(fact => fact.id)).size).toBe(facts.length);
      for (const fact of facts) { expect(fact.answer).toBe(operation === 'addition' ? fact.a + fact.b : fact.a - fact.b); expect(fact.answer).toBeGreaterThanOrEqual(0); expect(fact.answer).toBeLessThanOrEqual(max); }
      expect(facts.some(fact => fact.a === 0 && fact.b === 0)).toBe(true);
    }
    const settings = { ...subjectSettings(), mathMax: max }, random = seededRandom(412);
    let previous: string | undefined; const seen = new Set<string>();
    for (let i = 0; i < 3000; i++) { const challenge = mathChallenge(settings, random, previous); expect(challenge.target.id).not.toBe(previous); previous = challenge.target.id; seen.add(previous);
      expect(challenge.options).toHaveLength(4); expect(new Set(challenge.options.map(option => option.displayText)).size).toBe(4);
      expect(challenge.options.filter(option => Number(option.displayText) === challenge.target.fact.answer)).toHaveLength(1);
      expect(challenge.options.every(option => Number(option.displayText) >= 0 && Number(option.displayText) <= max)).toBe(true);
      expect(challenge.instruction.endsWith('= ?')).toBe(true);
    }
    expect(seen.size).toBe(mathFacts(max, 'addition').length * 2);
  });
  it('keeps ordered facts separate while linking their fact family and honors operation toggles', () => {
    const sum = mathFacts(10, 'addition').find(fact => fact.a === 3 && fact.b === 4)!, reverse = mathFacts(10, 'addition').find(fact => fact.a === 4 && fact.b === 3)!, subtract = mathFacts(10, 'subtraction').find(fact => fact.a === 7 && fact.b === 4)!;
    expect(new Set([sum.id, reverse.id, subtract.id]).size).toBe(3); expect(sum.familyId).toBe(reverse.familyId); expect(sum.familyId).toBe(subtract.familyId);
    const settings = { ...subjectSettings(), addition: false }; expect(mathChallenge(settings, seededRandom(1)).target.fact.operation).toBe('subtraction');
    expect(() => mathChallenge({ ...settings, subtraction: false }, seededRandom(1))).toThrow('Enable');
  });
  it('never offers two valid graphemes for the same sound, including split equivalent mappings', () => {
    const k = { ...soundFixtures[0], id: 'k', soundId: 'k', allowedGraphemes: ['c', 'k'] };
    const alias = { ...k, id: 'alias', allowedGraphemes: ['ck'] };
    const other = { ...soundFixtures[1], allowedGraphemes: ['ck', 's'] };
    const random = seededRandom(1);
    for (let i = 0; i < 200; i++) { const task = soundChallenge(k, [k, alias, other], random, false); expect(task.modeled).toBe(false); expect(task.options.map(option => option.displayText).filter(text => ['c', 'k', 'ck'].includes(text))).toHaveLength(1); expect(task.options.some(option => option.displayText === 's')).toBe(true); }
    expect(soundChallenge(k, [k, alias], random, false).modeled).toBe(true);
  });
  it('rejects invalid sound metadata and unavailable audio without inventing a sound', () => {
    for (const patch of [{ allowedGraphemes: [] }, { allowedGraphemes: ['c', 'c'] }, { allowedGraphemes: ['C'] }, { allowedGraphemes: 'm' }, { audioRef: null }, { approved: false }]) expect(() => validatePhonics({ ...soundFixtures[0], ...patch } as PhonicsItem)).toThrow();
    expect(() => soundChallenge({ ...soundFixtures[0], enabled: false }, soundFixtures, seededRandom(1), false)).toThrow('enabled');
  });
});
describe('question compositions', () => {
  it('scales combat through six tiers and includes the new second in estimates', () => {
    expect(Array.from({ length: 7 }, (_, completed) => combatBurstDuration(completed))).toEqual([4000, 5000, 6000, 7000, 8000, 9000, 9000]);
    expect(missionEstimate(10)).toMatch(/2.*5 minutes/);
    expect(missionEstimate(2, 1, 5)).toMatch(/1.*3 minutes/);
  });
  it('preserves ordered repeated blocks and skips disabled subjects, including legacy zero weights', () => {
    const settings = subjectSettings(); const composition = [{ subject: 'words' as const, questions: 2 }, { subject: 'math' as const, questions: 1 }, { subject: 'words' as const, questions: 1 }];
    expect(questionSequence(composition, selectedSubjects('mixed', settings))).toEqual(['words', 'words', 'math', 'words']);
    settings.enabled.phonics = false; settings.weights.math = 0;
    const enabled = selectedSubjects('mixed', settings); expect(enabled).toEqual(['words']);
    expect(questionSequence(composition, enabled)).toEqual(['words', 'words', 'words']);
    expect(selectedSubjects('phonics', settings)).toEqual([]); settings.enabled.words = false;
    expect(questionSequence(composition, selectedSubjects('mixed', settings))).toEqual([]);
  });
  it('bounds plans and supplies compatible defaults for older saves', () => {
    for (const value of [[], [{ subject: 'words', questions: 0 }], [{ subject: 'math', questions: 1.5 }], [{ subject: 'unknown', questions: 4 }], Array(3).fill({ subject: 'words', questions: 50 })]) expect(validComposition(value)).toBe(false);
    expect(validComposition(missionComposition())).toBe(true);
  });
});
