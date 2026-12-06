import { announceSpeech, libraryPlan } from './voiceLibrary';

let activeAudio: AudioPreview | undefined;

export class AudioPreview {
  private recording?: HTMLAudioElement;
  private pending?: (error: Error) => void;
  private generation = 0;

  get otherAudioActive(): boolean { return Boolean(activeAudio && activeAudio !== this); }

  voices(): SpeechSynthesisVoice[] {
    return 'speechSynthesis' in window
      ? speechSynthesis.getVoices().filter(voice => voice.lang.toLowerCase().startsWith('en'))
      : [];
  }

  cancel(): void {
    this.generation++;
    this.recording?.pause();
    this.recording = undefined;
    if (activeAudio === this) {
      activeAudio = undefined;
      if ('speechSynthesis' in window) speechSynthesis.cancel();
    }
    const reject = this.pending;
    this.pending = undefined;
    reject?.(new Error('Audio interrupted. Press preview to listen again.'));
  }

  playSample(): Promise<void> {
    return this.playFile('/assets/audio/class-preview.wav');
  }

  playFile(path: string, volume = 1, rate = 1): Promise<void> {
    this.cancel();
    activeAudio?.cancel();
    activeAudio = this;
    const audio = new Audio(path);
    audio.volume = volume;
    audio.playbackRate = rate;
    audio.preservesPitch = true;
    this.recording = audio;
    return this.run((resolve, reject) => {
      audio.onended = resolve;
      audio.onerror = () => reject(new Error('The audio sample could not play.'));
      void audio.play().catch(() => reject(new Error('Audio is unavailable. Try the preview button again.')));
    }, 15000 / rate);
  }

  /** Play clips one after another as a single interruptible line. */
  playFiles(paths: readonly string[], volume = 1, rate = 1): Promise<void> {
    this.cancel();
    activeAudio?.cancel();
    activeAudio = this;
    const generation = this.generation;
    return this.run((resolve, reject) => {
      let index = 0;
      const next = () => {
        if (generation !== this.generation) return;
        if (index >= paths.length) { resolve(); return; }
        const audio = new Audio(paths[index++]);
        audio.volume = volume;
        audio.playbackRate = rate;
        audio.preservesPitch = true;
        this.recording = audio;
        audio.onended = next;
        audio.onerror = () => reject(new Error('The narrator audio could not play.'));
        void audio.play().catch(() => reject(new Error('Audio is unavailable. Try the preview button again.')));
      };
      next();
    }, (15000 + paths.length * 3000) / rate);
  }

  /**
   * Say a word or sentence in WordShip's narrator voice when the library has it,
   * otherwise with the given device voice. Rejects when neither can say it.
   */
  say(text: string, voice: SpeechSynthesisVoice | undefined, consent: boolean, volume = 1, rate = 1): Promise<void> {
    const clips = libraryPlan(text);
    if (clips) {
      announceSpeech(text, 'library', rate);
      const playing = this.playFiles(clips, volume, rate), generation = this.generation;
      // A clip that cannot load (offline before it was cached) falls back to the device voice.
      return playing.catch(error => {
        if (!voice || generation !== this.generation) throw error;
        return this.speak(voice, consent, text, volume, rate);
      });
    }
    if (!voice) return Promise.reject(new Error('No available voice. Choose a device voice in the Parent area.'));
    return this.speak(voice, consent, text, volume, rate);
  }

  /** True when the narrator library can say this text without a device voice. */
  static inLibrary(text: string): boolean { return Boolean(libraryPlan(text)); }

  speak(voice: SpeechSynthesisVoice, consent: boolean, text = 'class', volume = 1, rate = 1): Promise<void> {
    if (!voice.localService && !consent) return Promise.reject(new Error('Enable remote voice consent before using this voice.'));
    this.cancel();
    activeAudio?.cancel();
    activeAudio = this;
    return this.run((resolve, reject) => {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.volume = volume;
      utterance.rate = rate;
      utterance.voice = voice;
      utterance.lang = voice.lang;
      utterance.onend = resolve;
      utterance.onerror = () => reject(new Error('This voice could not play. Choose another voice or try again.'));
      announceSpeech(text, 'device', rate);
      speechSynthesis.speak(utterance);
    }, Math.max(15000, text.length * 90 + 5000) / rate);
  }

  private run(start: (resolve: () => void, reject: (error: Error) => void) => void, timeoutMs = 15000): Promise<void> {
    const generation = this.generation;
    return new Promise((resolve, reject) => {
      let settled = false;
      let timeout: ReturnType<typeof setTimeout>;
      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        if (this.generation === generation) {
          this.pending = undefined;
          if (activeAudio === this) activeAudio = undefined;
        }
        if (error) reject(error);
        else resolve();
      };
      this.pending = finish;
      timeout = setTimeout(() => {
        if (this.generation === generation) this.cancel();
        finish(new Error('Audio did not finish. Try another preview.'));
      }, timeoutMs);
      try { start(() => finish(), error => finish(error)); }
      catch { finish(new Error('Audio could not start. Try again.')); }
    });
  }
}
