import index from './voice-index.json';
import type { MathFact } from '../learning/challenges';
import type { SpeechMode } from '../learning/mission';

/**
 * WordShip's bundled narrator: pre-generated clips (Kokoro, voice "Bella") for
 * about 1,500 early-reader words, mission instructions and every math sentence.
 * Generated and reviewed with scripts/voice; flagged clips are left out of the
 * index, so they fall back to a recording or the device voice.
 */
export const voiceLibrary = index as { voice: string; version: string; base: string; clips: Record<string, string> };

/** Lookup key shared with scripts/voice/phonemes.mjs speechKey(): keep them identical. */
export function speechKey(text: string): string {
  return text.normalize('NFKC').replace(/[‘’]/g, "'").toLowerCase().replace(/\s+/g, ' ').trim().replace(/[.!?]+$/, '').trim();
}

/** The library clip that says exactly this word or sentence. */
export function clipFor(text: string): string | undefined {
  const file = voiceLibrary.clips[speechKey(text)];
  return file ? `${voiceLibrary.base}${file}.mp3` : undefined;
}

/**
 * Clips that say the text in order: whole, else sentence by sentence, else a
 * sentence's comma-separated parts ("Nice collecting, Sam!"). Undefined if any part is missing.
 */
export function libraryPlan(text: string): string[] | undefined {
  const whole = clipFor(text);
  if (whole) return [whole];
  const clips: string[] = [];
  for (const sentence of text.match(/[^.!?]+[.!?]*/g) ?? []) {
    if (!sentence.trim()) continue;
    const clip = clipFor(sentence);
    if (clip) { clips.push(clip); continue; }
    const parts = sentence.split(',').map(part => part.trim()).filter(Boolean);
    if (parts.length < 2) return undefined;
    for (const part of parts) { const piece = clipFor(part); if (!piece) return undefined; clips.push(piece); }
  }
  return clips.length ? clips : undefined;
}

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const numberWord = (value: number) => NUMBER_WORDS[value] ?? String(value);

/** The sentences for a math prompt, in the wording the library was generated with. */
export function mathSpeech(fact: Pick<MathFact, 'a' | 'b' | 'answer' | 'operation'>, mode: SpeechMode): string[] {
  const operation = fact.operation === 'addition' ? 'plus' : 'minus';
  const [a, b, answer] = [fact.a, fact.b, fact.answer].map(numberWord);
  const question = `What is ${a} ${operation} ${b}?`;
  if (mode === 'confirmation') return [answer];
  if (mode === 'model') return ["Let's learn.", `${a[0].toUpperCase()}${a.slice(1)} ${operation} ${b} equals ${answer}.`];
  return [mode === 'correction' ? "Let's try that one again." : 'Math.', question];
}

/** The instruction clips said before a whole word. */
export function wordCues(mode: SpeechMode, spelling: boolean): string[] {
  const verb = spelling ? 'Spell' : 'Find';
  return mode === 'prompt' ? [verb] : mode === 'correction' ? ["Let's try that one again.", verb] : mode === 'model' ? ["Let's learn."] : [];
}

export const SOUND_CUES: Record<Exclude<SpeechMode, 'confirmation'>, string> = {
  prompt: 'Listen to the sound.', model: "Let's learn this sound.", correction: "Let's try that sound again.",
};

/** Reports each spoken line, so tests and tools can follow narration from any source. */
export function announceSpeech(text: string, source: 'library' | 'device' | 'recording', rate = 1): void {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function' || typeof CustomEvent !== 'function') return;
  try { window.dispatchEvent(new CustomEvent('wordship:speech', { detail: { text, source, rate } })); } catch { /* reporting never blocks speech */ }
}

/** Every library sentence a mission can say, so they can be cached for offline play. */
export function missionClips(math: boolean): string[] {
  const texts = ['Find', 'Spell', "Let's try that one again.", "Let's learn.", ...Object.values(SOUND_CUES)];
  if (math) for (const operation of ['addition', 'subtraction'] as const) for (let a = 0; a <= 10; a++) for (let b = 0; b <= 10; b++) {
    const answer = operation === 'addition' ? a + b : a - b;
    if (answer >= 0 && answer <= 10) for (const mode of ['prompt', 'model', 'confirmation'] as const) texts.push(...mathSpeech({ a, b, answer, operation }, mode));
  }
  return [...new Set(texts.map(clipFor).filter((path): path is string => Boolean(path)))];
}

const warmed = new Set<string>();
/**
 * Ask the installed app's service worker to keep these clips for offline play.
 * Fetches quietly, a few at a time, and only once per clip per page load.
 */
export function warmVoiceCache(paths: readonly string[]): void {
  if (typeof navigator === 'undefined' || !navigator.serviceWorker?.controller) return;
  const queue = paths.filter(path => !warmed.has(path));
  queue.forEach(path => warmed.add(path));
  const next = (): void => {
    const path = queue.shift();
    if (path) void fetch(path).catch(() => warmed.delete(path)).finally(next);
  };
  for (let lane = 0; lane < 3; lane++) next();
}
