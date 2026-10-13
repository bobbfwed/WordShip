import defaults from '../../default-config.json';

export type SpellingState = {
  correctPrefix: string; totalLetters: number; timeLimitMs: number; remainingMs: number;
  mistakes: number; timeouts: number; lastMistake: string; timedOut: boolean;
};

export function newSpelling(word: string): SpellingState {
  const timeLimitMs = defaults.spelling.millisecondsPerLetter + defaults.spelling.firstLetterExtraMs;
  return { correctPrefix: '', totalLetters: word.length, timeLimitMs, remainingMs: timeLimitMs,
    mistakes: 0, timeouts: 0, lastMistake: '', timedOut: false };
}

export function spellingCharacter(key: string): string | undefined {
  const normalized = key.toLowerCase().replace('’', "'");
  return /^[a-z'-]$/.test(normalized) ? normalized : undefined;
}
