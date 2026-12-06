import recordings from './starter-recordings.json';
import cues from './mission-cues.json';
import type { AudioAsset } from '../learning/records';
import type { MissionAudio, SpeechMode } from '../learning/mission';
import type { Profile, Word } from '../storage/repository';
import { AudioPreview } from './preview';
import defaults from '../../default-config.json';
import { validatePhonics, type MissionTarget, type PhonicsItem } from '../learning/challenges';
import { SOUND_CUES, announceSpeech, clipFor, mathSpeech, wordCues } from './voiceLibrary';
import { localWordNarrator } from './wordNarrator';

export const starterRecordings = recordings;
export const missionCues = cues;
export function soundEligible(item: PhonicsItem, assets: AudioAsset[]): boolean {
  try { validatePhonics(item); } catch { return false; }
  return item.enabled && item.approved && assets.some(asset => asset.id === item.audioRef && asset.wordId === item.id && asset.transcript === item.soundId && asset.approved && asset.blob?.size > 0);
}

/** The narrator library clip for a word, by its shown spelling or its normalized text. */
export function libraryClipFor(word: Pick<Word, 'displayText' | 'normalizedText'>): string | undefined {
  return clipFor(word.displayText) ?? clipFor(word.normalizedText);
}

/** A parent-uploaded, approved whole-word recording (not a bundled starter file). */
export function uploadedRecordingFor(word: Word, assets: AudioAsset[]): Blob | undefined {
  if (!word.audioRef || word.audioRef.startsWith('bundled-word-')) return undefined;
  const recording = recordingFor(word, assets);
  return recording instanceof Blob ? recording : undefined;
}

/**
 * Where a word's audio comes from, in order: a parent's own recording, the
 * narrator library, an older bundled starter file, then the device voice.
 */
export function wordAudioFile(word: Word, assets: AudioAsset[]): Blob | string | undefined {
  return wordAudioFiles(word, assets)[0];
}

/** Every available file for a word, in the order of wordAudioFile(). */
export function wordAudioFiles(word: Word, assets: AudioAsset[]): Array<Blob | string> {
  return [uploadedRecordingFor(word, assets), libraryClipFor(word), recordingFor(word, assets)]
    .filter((file, index, all): file is Blob | string => Boolean(file) && all.indexOf(file) === index);
}

/**
 * The device voice for text outside the library: the saved choice when this
 * device has it (remote voices only with consent), else a local English voice.
 * A voice saved on another synced device therefore never blocks play here.
 */
export function fallbackVoice(profile: Pick<Profile, 'voiceURI' | 'remoteVoiceConsent'>, voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  const saved = profile.voiceURI ? voices.find(entry => entry.voiceURI === profile.voiceURI) : undefined;
  return saved && (saved.localService || profile.remoteVoiceConsent) ? saved : localWordNarrator(voices);
}

export function recordingFor(word: Word, assets: AudioAsset[], approved = true): Blob | string | undefined {
  if (word.audioRef?.startsWith('bundled-word-') && (!approved || word.audioStatus === 'approved_recording'))
    return recordings.find(asset => asset.id === word.audioRef && asset.transcript === word.normalizedText)?.path;
  const blob = assets.find(asset => asset.id === word.audioRef && asset.wordId === word.id && (!approved || asset.approved))?.blob;
  return blob && blob.size > 0 ? blob : undefined;
}

/** Whole-word device TTS is approved by default. Only an explicit parent flag blocks it. */
export function isWordPronunciationApproved(word: Word): boolean {
  return word.audioStatus !== 'needs_review';
}

/** Compatibility alias retained for existing callers. */
export function pronunciationReviewed(word: Word): boolean {
  return isWordPronunciationApproved(word);
}

/** True when the word can be said: not flagged, and with a recording, a library clip or a usable device voice. */
export function audioEligible(word: Word, assets: AudioAsset[], profile: Profile, voices: SpeechSynthesisVoice[]): boolean {
  if (!isWordPronunciationApproved(word)) return false;
  return Boolean(wordAudioFile(word, assets) || fallbackVoice(profile, voices));
}

export class WordAudio implements MissionAudio {
  private readonly preview = new AudioPreview();
  private readonly context = new AudioContext();
  private source?: AudioBufferSourceNode;
  private reject?: (reason: Error) => void;
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly wordFiles = new Map<string, Blob>();
  private readonly slowUrls = new Map<string, string>();
  private generation = 0;
  private quiet = true;
  private nextMusicAt = 0;
  private readonly combatBuffers = new Map<string, AudioBuffer>();
  private readonly combatLastPlayed = new Map<string, number>();
  private readonly combatSources = new Set<AudioBufferSourceNode>();
  private disposed = false;

  /** Words said by the device voice because no recording or library clip could load. */
  private readonly deviceWords = new Set<string>();

  constructor(private readonly profile: Profile, private readonly voices: SpeechSynthesisVoice[], private readonly assets: AudioAsset[]) {}

  async unlock(): Promise<void> { await this.context.resume(); }
  setPaused(paused: boolean): void {
    const action = paused ? this.context.suspend() : this.context.resume();
    void action.catch(() => {});
  }

  private get volume(): number { return this.profile.narrationVolume ?? 1; }

  /** Load every word and instruction clip before play, so a missing file fails at launch, not mid-mission. */
  async prepare(words: Word[], _recognitionCues = true): Promise<void> {
    const device = fallbackVoice(this.profile, this.voices);
    let usesClips = false;
    for (const word of words) {
      if (!isWordPronunciationApproved(word)) throw new Error('Clear the pronunciation review flag on every active word before playing.');
      // Try each file in order (a clip not yet cached offline falls through to the next).
      // The older bundled starter files are a last resort, after the device voice.
      let failure: unknown;
      const starter = word.audioRef?.startsWith('bundled-word-') ? recordingFor(word, this.assets) : undefined;
      for (const file of wordAudioFiles(word, this.assets).filter(file => !device || file !== starter)) {
        try {
          const blob = typeof file === 'string' ? await this.fetchBlob(file) : file;
          this.buffers.set(word.id, await this.decode(blob));
          this.wordFiles.set(word.id, blob);
          usesClips = true; failure = undefined;
          break;
        } catch (error) { failure = error; }
      }
      if (this.buffers.has(word.id)) continue;
      if (!device) throw failure instanceof Error ? failure : new Error('Choose an available device voice for words outside the WordShip voice library.');
      this.deviceWords.add(word.id);
    }
    // Instruction clips are loaded now; a missing one is spoken by the device voice, or skipped.
    if (usesClips) for (const text of ['Find', 'Spell', "Let's try that one again.", "Let's learn."]) await this.clip(text).catch(() => undefined);
  }

  async preparePhonics(items: PhonicsItem[]): Promise<void> {
    for (const item of items) {
      if (!soundEligible(item, this.assets)) throw new Error('Upload, preview and approve every enabled phoneme recording before playing Sounds.');
      const blob = this.assets.find(asset => asset.id === item.audioRef)!.blob;
      this.buffers.set(item.id, await this.decode(blob)); this.wordFiles.set(item.id, blob);
    }
    for (const text of Object.values(SOUND_CUES)) await this.clip(text).catch(() => undefined);
  }

  private async fetchBlob(path: string): Promise<Blob> {
    const response = await fetch(path);
    if (!response.ok) throw new Error('A selected recording is unavailable.');
    return response.blob();
  }

  private async decode(file: Blob | string): Promise<AudioBuffer> {
    const bytes = typeof file === 'string' ? await (await this.fetchBlob(file)).arrayBuffer() : await file.arrayBuffer();
    return this.context.decodeAudioData(bytes);
  }

  /** A decoded narrator-library sentence, loaded once. Rejects when the library has no clip for it. */
  private async clip(text: string): Promise<AudioBuffer> {
    const path = clipFor(text);
    if (!path) throw new Error(`The narrator has no clip for "${text}".`);
    let buffer = this.buffers.get(path);
    if (!buffer) { buffer = await this.decode(path); this.buffers.set(path, buffer); }
    return buffer;
  }

  private playBuffer(buffer: AudioBuffer, generation: number): Promise<void> {
    if (generation !== this.generation) return Promise.reject(new Error('Interrupted audio.'));
    return new Promise((resolve, reject) => {
      const source = this.context.createBufferSource(), gain = this.context.createGain();
      source.buffer = buffer; gain.gain.value = this.volume;
      source.connect(gain); gain.connect(this.context.destination); this.source = source; this.reject = reject;
      source.onended = () => {
        source.disconnect(); gain.disconnect();
        if (generation === this.generation) { this.source = undefined; this.reject = undefined; resolve(); }
      };
      source.start();
    });
  }

  /** Say library sentences in order. Resolves false (without sound) when any clip is unavailable. */
  private async playClips(texts: string[], generation: number): Promise<boolean> {
    let buffers: AudioBuffer[];
    try { buffers = await Promise.all(texts.map(text => this.clip(text))); }
    catch { return false; }
    if (this.context.state !== 'running') await this.context.resume();
    for (const buffer of buffers) await this.playBuffer(buffer, generation);
    return true;
  }

  /** Play a prepared word or sound, slowed with pitch kept when the rate is reduced. */
  private async playPrepared(id: string, buffer: AudioBuffer, rate: number, generation: number): Promise<void> {
    if (generation !== this.generation) throw new Error('Interrupted audio.');
    if (rate === defaults.audio.normalSpeechRate) return this.playBuffer(buffer, generation);
    // HTML media preserves pitch when slowing; changing a buffer-source rate would lower it.
    let url = this.slowUrls.get(id);
    if (!url) { url = URL.createObjectURL(this.wordFiles.get(id)!); this.slowUrls.set(id, url); }
    return this.preview.playFile(url, this.volume, rate);
  }

  async play(word: MissionTarget, mode: SpeechMode, rate = defaults.audio.normalSpeechRate): Promise<void> {
    this.cancel();
    const generation = this.generation;
    const buffer = this.buffers.get(word.id);
    const device = fallbackVoice(this.profile, this.voices);
    this.quiet = true;
    if ('subject' in word && word.subject !== 'spelling') {
      if (word.subject === 'math') {
        if (this.volume <= 0) return; // Math always has its visible equation; speech is optional.
        const texts = mathSpeech(word.fact, mode);
        announceSpeech(texts.join(' '), 'library', rate);
        if (await this.playClips(texts, generation)) return;
        if (generation !== this.generation) throw new Error('Interrupted audio.');
        if (!device) return;
        const fact = word.fact, question = `What is ${fact.a} ${fact.operation === 'addition' ? 'plus' : 'minus'} ${fact.b}?`;
        const text = mode === 'confirmation' ? String(fact.answer) : mode === 'model'
          ? `Let's learn. ${fact.a} ${fact.operation === 'addition' ? 'plus' : 'minus'} ${fact.b} equals ${fact.answer}.`
          : mode === 'correction' ? `Let's try that one again. ${question}` : `Math. ${question}`;
        return this.preview.speak(device, this.profile.remoteVoiceConsent, text, this.volume, rate);
      }
      if (!buffer || !soundEligible(word.sound, this.assets)) throw new Error('This sound needs its approved recording.');
      if (this.context.state !== 'running') await this.context.resume();
      if (generation !== this.generation) throw new Error('Interrupted audio.');
      if (mode !== 'confirmation' && this.volume > 0) {
        const cue = SOUND_CUES[mode];
        announceSpeech(cue, 'library', 1);
        if (!await this.playClips([cue], generation) && device) await this.preview.speak(device, this.profile.remoteVoiceConsent, cue, this.volume, 1);
      }
      return this.playPrepared(word.id, buffer, rate, generation);
    }
    const spelling = 'subject' in word && word.subject === 'spelling';
    const wordText = word.pronunciationOverride?.trim() || word.displayText;
    const line = mode === 'prompt' ? `${spelling ? 'Spell' : 'Find'} ${wordText}.` : mode === 'correction' ? `Let's try that one again. ${spelling ? 'Spell' : 'Find'} ${wordText}.`
      : mode === 'model' ? `Let's learn. ${wordText}.` : wordText;
    if (buffer) {
      if (this.context.state !== 'running') await this.context.resume();
      if (generation !== this.generation) throw new Error('Interrupted audio.');
      announceSpeech(line, uploadedRecordingFor(word as Word, this.assets) ? 'recording' : 'library', rate);
      const cues = wordCues(mode, spelling);
      if (cues.length && !await this.playClips(cues, generation) && device && generation === this.generation)
        await this.preview.speak(device, this.profile.remoteVoiceConsent, cues.join(' '), this.volume, 1);
      return this.playPrepared(word.id, buffer, rate, generation);
    }
    if (!device || !this.deviceWords.has(word.id) && !audioEligible(word, this.assets, this.profile, this.voices))
      throw new Error('Choose an available device voice for this word first.');
    return this.preview.speak(device, this.profile.remoteVoiceConsent, line, this.volume, rate);
  }

  cancel(): void {
    this.generation++;
    this.preview.cancel();
    this.stopCombat();
    this.source?.stop(); this.source = undefined;
    const reject = this.reject; this.reject = undefined;
    reject?.(new Error('Interrupted audio.'));
  }

  setQuiet(quiet: boolean): void { this.quiet = quiet; if (quiet) this.stopCombat(); }

  /** Preload equipped chiptune cues so missing selected audio fails before play. */
  async prepareCombat(weaponId: string, pulseId: string): Promise<void> {
    if ((this.profile.effectsVolume ?? .35) <= 0) return;
    const files = [weaponId, pulseId].filter(id => /^(weapon|pulse)\.[a-z0-9-]+$/.test(id));
    for (const id of files) {
      if (this.combatBuffers.has(id)) continue;
      const [category, slug] = id.split('.');
      const url = `/assets/expansion/audio/${category === 'weapon' ? 'weapons' : 'pulses'}/${slug}.wav`;
      const response = await fetch(url);
      if (!response.ok) throw new Error(`The selected ${category} sound could not load.`);
      this.combatBuffers.set(id, await this.context.decodeAudioData(await response.arrayBuffer()));
    }
  }

  playCombat(id: string): void {
    const buffer = this.combatBuffers.get(id);
    if (!buffer || this.quiet || this.context.state !== 'running') return;
    const now = this.context.currentTime, rateLimit = id.startsWith('pulse.') ? .42 : .11;
    if (now - (this.combatLastPlayed.get(id) ?? -Infinity) < rateLimit) return;
    this.combatLastPlayed.set(id, now);
    const source = this.context.createBufferSource(), gain = this.context.createGain();
    source.buffer = buffer; gain.gain.value = Math.max(0, Math.min(1, this.profile.effectsVolume ?? .35)) * .42;
    source.connect(gain); gain.connect(this.context.destination); this.combatSources.add(source);
    source.onended = () => { this.combatSources.delete(source); source.disconnect(); gain.disconnect(); };
    source.start();
  }

  private stopCombat(): void { for (const source of this.combatSources) { try { source.stop(); } catch {} } this.combatSources.clear(); }

  spellingError(): void { this.effect('error'); }

  effect(kind: 'shot' | 'burst' | 'hit' | 'star' | 'error'): void {
    const volume = (this.profile.effectsVolume ?? .35) * (this.quiet && kind !== 'error' ? .12 : 1);
    const frequencies = { shot: 520, burst: 110, hit: 160, star: 880, error: 180 };
    this.tone(frequencies[kind], kind === 'burst' ? .2 : kind === 'error' ? .14 : .07,
      volume * (kind === 'error' ? .25 : .13), kind === 'star' ? 'sine' : 'triangle');
  }

  music(): void {
    const time = this.context.currentTime;
    if (time < this.nextMusicAt) return;
    this.nextMusicAt = time + 4;
    const volume = (this.profile.musicVolume ?? .12) * (this.quiet ? .12 : 1);
    this.tone(130.81, 1.4, volume * .08, 'sine');
    this.tone(196, 1.2, volume * .04, 'sine');
  }

  private tone(frequency: number, duration: number, volume: number, type: OscillatorType): void {
    if (!volume || this.context.state !== 'running') return;
    const oscillator = this.context.createOscillator(), gain = this.context.createGain();
    oscillator.type = type; oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, this.context.currentTime);
    gain.gain.exponentialRampToValueAtTime(.0001, this.context.currentTime + duration);
    oscillator.connect(gain); gain.connect(this.context.destination);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    oscillator.start(); oscillator.stop(this.context.currentTime + duration);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.cancel();
    this.stopCombat();
    for (const url of this.slowUrls.values()) URL.revokeObjectURL(url);
    this.slowUrls.clear(); this.wordFiles.clear(); this.buffers.clear();
    void this.context.close().catch(() => {});
  }
}
