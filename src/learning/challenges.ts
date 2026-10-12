import type { Word } from '../storage/repository';
import type { SubjectSettings } from './subjects';
import { shuffle } from './words';

export type AnswerOption = Pick<Word, 'id' | 'displayText' | 'normalizedText'> & { pronunciationOverride?: string | null };
export type MathFact = { id: string; operation: 'addition' | 'subtraction'; a: number; b: number; answer: number; familyId: string };
export type PhonicsItem = { id: string; profileId?: string; soundId: string; parentLabel: string; allowedGraphemes: string[];
  enabled: boolean; audioRef: string | null; approved: boolean };
export type MathTarget = AnswerOption & { subject: 'math'; fact: MathFact };
export type SoundTarget = AnswerOption & { subject: 'phonics'; sound: PhonicsItem };
export type SpellingTarget = Word & { subject: 'spelling' };
export type MissionTarget = Word | MathTarget | SoundTarget | SpellingTarget;
export function mathFacts(max: 5 | 10, operation: MathFact['operation']): MathFact[] {
  const facts: MathFact[] = [];
  for (let a = 0; a <= max; a++) for (let b = 0; b <= max; b++) {
    const answer = operation === 'addition' ? a + b : a - b;
    if (answer < 0 || answer > max) continue;
    facts.push({ id: `math:${operation}:${a}:${b}`, operation, a, b, answer,
      familyId: `family:${[operation === 'addition' ? a : b, operation === 'addition' ? b : answer].sort((x, y) => x - y).join(':')}:${operation === 'addition' ? answer : a}` });
  }
  return facts;
}
export function mathChallenge(settings: SubjectSettings, random: () => number, previous?: string) {
  const operations: MathFact['operation'][] = [];
  if (settings.addition) operations.push('addition'); if (settings.subtraction) operations.push('subtraction');
  if (!operations.length) throw new Error('Enable addition or subtraction before playing Math.');
  const operation = operations[Math.floor(random() * operations.length)];
  const pool = mathFacts(settings.mathMax, operation).filter(fact => fact.id !== previous);
  const fact = pool[Math.floor(random() * pool.length)];
  const target: MathTarget = { id: fact.id, normalizedText: String(fact.answer), displayText: String(fact.answer), subject: 'math', fact };
  const numbers = Array.from({ length: settings.mathMax + 1 }, (_, value) => value).filter(value => value !== fact.answer)
    .sort((a, b) => Math.abs(a - fact.answer) - Math.abs(b - fact.answer));
  const decoys = shuffle(numbers.slice(0, 5), random).slice(0, 3);
  const options: AnswerOption[] = shuffle([target, ...decoys.map(decoy => ({ id: `${fact.id}:choice:${decoy}`, normalizedText: String(decoy), displayText: String(decoy) }))], random);
  return { target, options, instruction: `${fact.a} ${operation === 'addition' ? '+' : '−'} ${fact.b} = ?` };
}
export function validatePhonics(item: PhonicsItem) {
  if (typeof item.id !== 'string' || !item.id || item.id.length > 100 || typeof item.soundId !== 'string' || !/^[a-z0-9-]{1,40}$/.test(item.soundId)
    || typeof item.parentLabel !== 'string' || !item.parentLabel || item.parentLabel.length > 80
    || !Array.isArray(item.allowedGraphemes) || !item.allowedGraphemes.length || item.allowedGraphemes.length > 10
    || item.allowedGraphemes.some(text => !/^[a-z]{1,4}$/.test(text))
    || new Set(item.allowedGraphemes).size !== item.allowedGraphemes.length
    || typeof item.enabled !== 'boolean' || typeof item.approved !== 'boolean' || item.audioRef !== null && (typeof item.audioRef !== 'string' || !item.audioRef || item.audioRef.length > 100)
    || item.enabled && !item.approved
    || item.approved && !item.audioRef) throw new Error('Use a reviewed sound with distinct valid graphemes and an approved recording.');
}
export function soundChallenge(item: PhonicsItem, pool: PhonicsItem[], random: () => number, modeled: boolean) {
  validatePhonics(item);
  if (!item.enabled || !item.approved || !item.audioRef) throw new Error('This sound needs an enabled, approved recording.');
  const valid = new Set([...item.allowedGraphemes, ...pool.filter(other => other.soundId === item.soundId && other.approved).flatMap(other => other.allowedGraphemes)]);
  const letter = item.allowedGraphemes[Math.floor(random() * item.allowedGraphemes.length)];
  const target: SoundTarget = { id: item.id, normalizedText: letter, displayText: letter, subject: 'phonics', sound: item };
  const decoys = [...new Set(pool.filter(other => other.enabled && other.approved && other.audioRef && other.soundId !== item.soundId)
    .flatMap(other => other.allowedGraphemes))].filter(letter => !valid.has(letter));
  const teach = modeled || !decoys.length;
  const decoy = decoys[Math.floor(random() * decoys.length)];
  const options: AnswerOption[] = teach ? [target] : shuffle([target, { id: `${item.id}:choice:${decoy}`, normalizedText: decoy, displayText: decoy }], random);
  return { target, options, modeled: teach, instruction: 'Listen to the sound. Collect its letter.' };
}
