import { AudioPreview } from './preview';

export type ReadThroughProgress = {
  phase: 'reading' | 'complete' | 'error';
  completed: number;
  total: number;
  word: string | null;
  error?: string;
};

/** One cancellable sequence. A stopped/replaced sequence cannot start another word. */
export class WordReadThrough {
  private generation = 0;
  constructor(private readonly audio: Pick<AudioPreview, 'say' | 'cancel'> = new AudioPreview()) {}

  cancel(): void {
    this.generation++;
    this.audio.cancel();
  }

  /** Reads each word with the narrator library, or the device voice for words outside it. */
  async read(words: readonly string[], voice: SpeechSynthesisVoice | undefined, consent: boolean,
    onProgress: (progress: ReadThroughProgress) => void): Promise<void> {
    this.cancel();
    const generation = this.generation;
    for (let index = 0; index < words.length; index++) {
      if (generation !== this.generation) return;
      onProgress({ phase: 'reading', completed: index, total: words.length, word: words[index] });
      try { await this.audio.say(words[index], voice, consent); }
      catch (error) {
        if (generation === this.generation) onProgress({ phase: 'error', completed: index, total: words.length,
          word: words[index], error: error instanceof Error ? error.message : 'The word could not play.' });
        return;
      }
    }
    if (generation === this.generation) onProgress({ phase: 'complete', completed: words.length, total: words.length, word: null });
  }
}
