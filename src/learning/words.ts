import defaults from '../../default-config.json';
import type { Word } from '../storage/repository';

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

export function wordWeight(word: Word, today: string): number {
  const age = Math.max(0, (Date.parse(today) - Date.parse(word.introducedDate)) / 86400000);
  const recency = age < 7 ? 6 : age < 21 ? 3 : 1;
  return word.active ? recency * (defaults.scheduling.priorityWeights[word.priority as Priority] ?? 1) : 0;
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
  private readonly history: string[] = [];
  private readonly coverage: Word[];

  constructor(private readonly pool: Word[], private readonly modeled: Set<string>,
    private readonly random: () => number, private readonly today: string) {
    this.coverage = shuffle(pool.filter(word => !modeled.has(word.id)), random);
  }

  next(): { target: Word; modeled: boolean } {
    let target = this.coverage.shift();
    const modeled = Boolean(target);
    if (!target) {
      let candidates = this.pool.filter(word => !this.history.slice(-2).includes(word.id));
      if (!candidates.length) candidates = this.pool.filter(word => word.id !== this.history.at(-1));
      if (!candidates.length) candidates = this.pool;
      if (!candidates.length) throw new Error('No eligible words.');
      let value = this.random() * candidates.reduce((sum, word) => sum + wordWeight(word, this.today), 0);
      target = candidates.at(-1)!;
      for (const word of candidates) { value -= wordWeight(word, this.today); if (value < 0) { target = word; break; } }
    }
    this.history.push(target.id);
    return { target, modeled: modeled || this.pool.length === 1 };
  }
}
