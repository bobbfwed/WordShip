import recordings from './starter-recordings.json';
import cues from './mission-cues.json';
import type { AudioAsset } from '../learning/records';
import type { MissionAudio, SpeechMode } from '../learning/mission';
import type { Profile, Word } from '../storage/repository';
import { AudioPreview } from './preview';
import defaults from '../../default-config.json';
import { validatePhonics, type MissionTarget, type PhonicsItem } from '../learning/challenges';

export const starterRecordings = recordings;
export const missionCues = cues;
export function soundEligible(item: PhonicsItem, assets: AudioAsset[]): boolean {
  try { validatePhonics(item); } catch { return false; }
  return item.enabled && item.approved && assets.some(asset => asset.id === item.audioRef && asset.wordId === item.id && asset.transcript === item.soundId && asset.approved && asset.blob?.size > 0);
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

export function audioEligible(word: Word, assets: AudioAsset[], profile: Profile, voices: SpeechSynthesisVoice[]): boolean {
  if (!isWordPronunciationApproved(word)) return false;
  if (!profile.voiceURI) return Boolean(recordingFor(word, assets));
  const voice = voices.find(entry => entry.voiceURI === profile.voiceURI);
  return Boolean(voice && (voice.localService || profile.remoteVoiceConsent) && pronunciationReviewed(word));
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

  constructor(private readonly profile: Profile, private readonly voices: SpeechSynthesisVoice[], private readonly assets: AudioAsset[]) {}

  async unlock(): Promise<void> { await this.context.resume(); }
  setPaused(paused: boolean): void {
    const action = paused ? this.context.suspend() : this.context.resume();
    void action.catch(() => {});
  }

  async prepare(words: Word[], recognitionCues = true): Promise<void> {
    // A chosen device voice is the narrator for the entire game, including words with saved clips.
    if (this.profile.voiceURI) {
      if (words.some(word => !audioEligible(word, this.assets, this.profile, this.voices)))
        throw new Error('Choose an available voice and review each word before playing.');
      return;
    }
    if (recognitionCues && words.some(word => recordingFor(word, this.assets))) {
      if (!this.profile.cuesReviewed) throw new Error('Review the mission cues before playing with recordings.');
      for (const cue of cues) this.buffers.set(`cue-${cue.id}`, await this.decode(cue.path));
    }
    for (const word of words) {
      const file = recordingFor(word, this.assets);
      if (!file) continue;
      const blob = typeof file === 'string' ? await fetch(file).then(response => {
        if (!response.ok) throw new Error('A selected recording is unavailable.');
        return response.blob();
      }) : file;
      this.buffers.set(word.id, await this.decode(blob));
      this.wordFiles.set(word.id, blob);
    }
  }

  async preparePhonics(items: PhonicsItem[]): Promise<void> {
    for (const item of items) {
      if (!soundEligible(item, this.assets)) throw new Error('Upload, preview and approve every enabled phoneme recording before playing Sounds.');
      const blob = this.assets.find(asset => asset.id === item.audioRef)!.blob;
      this.buffers.set(item.id, await this.decode(blob)); this.wordFiles.set(item.id, blob);
    }
  }

  private async decode(file: Blob | string): Promise<AudioBuffer> {
    const bytes = typeof file === 'string' ? await fetch(file).then(response => {
      if (!response.ok) throw new Error('A selected recording is unavailable.');
      return response.arrayBuffer();
    }) : await file.arrayBuffer();
    return this.context.decodeAudioData(bytes);
  }

  private playBuffer(buffer: AudioBuffer, generation: number): Promise<void> {
    if (generation !== this.generation) return Promise.reject(new Error('Interrupted audio.'));
    return new Promise((resolve, reject) => {
      const source = this.context.createBufferSource(), gain = this.context.createGain();
      source.buffer = buffer; gain.gain.value = this.profile.narrationVolume ?? 1;
      source.connect(gain); gain.connect(this.context.destination); this.source = source; this.reject = reject;
      source.onended = () => {
        source.disconnect(); gain.disconnect();
        if (generation === this.generation) { this.source = undefined; this.reject = undefined; resolve(); }
      };
      source.start();
    });
  }

  async play(word: MissionTarget, mode: SpeechMode, rate = defaults.audio.normalSpeechRate): Promise<void> {
    this.cancel();
    const generation = this.generation;
    const buffer = this.buffers.get(word.id);
    this.quiet = true;
    if ('subject' in word && word.subject !== 'spelling') {
      const voice = this.profile.voiceURI ? this.voices.find(entry => entry.voiceURI === this.profile.voiceURI)
        : this.voices.find(entry => entry.localService);
      const usable = voice && (voice.localService || this.profile.remoteVoiceConsent) && (this.profile.narrationVolume ?? 1) > 0;
      if (word.subject === 'math') {
        if (!usable) return; // Math always has its visible equation; speech is optional.
        const fact = word.fact, question = `What is ${fact.a} ${fact.operation === 'addition' ? 'plus' : 'minus'} ${fact.b}?`;
        const text = mode === 'confirmation' ? String(fact.answer) : mode === 'model'
          ? `Let's learn. ${fact.a} ${fact.operation === 'addition' ? 'plus' : 'minus'} ${fact.b} equals ${fact.answer}.`
          : mode === 'correction' ? `Let's try that one again. ${question}` : `Math. ${question}`;
        return this.preview.speak(voice!, this.profile.remoteVoiceConsent, text, this.profile.narrationVolume ?? 1, rate);
      }
      if (!buffer || !soundEligible(word.sound, this.assets)) throw new Error('This sound needs its approved recording.');
      if (this.context.state !== 'running') await this.context.resume();
      if (generation !== this.generation) throw new Error('Interrupted audio.');
      if (usable && mode !== 'confirmation') await this.preview.speak(voice!, this.profile.remoteVoiceConsent,
        mode === 'model' ? "Let's learn this sound." : mode === 'correction' ? "Let's try that sound again." : 'Listen to the sound.', this.profile.narrationVolume ?? 1, 1);
      if (generation !== this.generation) throw new Error('Interrupted audio.');
      if (rate === defaults.audio.normalSpeechRate) return this.playBuffer(buffer, generation);
      let url = this.slowUrls.get(word.id);
      if (!url) { url = URL.createObjectURL(this.wordFiles.get(word.id)!); this.slowUrls.set(word.id, url); }
      return this.preview.playFile(url, this.profile.narrationVolume ?? 1, rate);
    }
    if (buffer) {
      if (this.context.state !== 'running') await this.context.resume();
      if (generation !== this.generation) throw new Error('Interrupted audio.');
      // Spelling uses the approved whole word without the recognition-only "Find" cue.
      const cue = 'subject' in word && word.subject === 'spelling' ? null
        : mode === 'prompt' ? 'find' : mode === 'correction' ? 'retry' : mode === 'model' ? 'teach' : null;
      if (cue) await this.playBuffer(this.buffers.get(`cue-${cue}`)!, generation);
      if (generation !== this.generation) throw new Error('Interrupted audio.');
      if (rate === defaults.audio.normalSpeechRate) await this.playBuffer(buffer, generation);
      else {
        // HTML media preserves pitch when slowing; changing a buffer-source rate would lower it.
        let url = this.slowUrls.get(word.id);
        if (!url) { url = URL.createObjectURL(this.wordFiles.get(word.id)!); this.slowUrls.set(word.id, url); }
        await this.preview.playFile(url, this.profile.narrationVolume ?? 1, rate);
      }
      return;
    }
    const voice = this.voices.find(entry => entry.voiceURI === this.profile.voiceURI);
    if (!voice || !audioEligible(word, this.assets, this.profile, this.voices)) throw new Error('Review the selected voice for this word first.');
    const wordText = word.pronunciationOverride?.trim() || word.displayText;
    const spelling = 'subject' in word && word.subject === 'spelling';
    const text = mode === 'prompt' ? `${spelling ? 'Spell' : 'Find'} ${wordText}.` : mode === 'correction' ? `Let's try that one again. ${spelling ? 'Spell' : 'Find'} ${wordText}.`
      : mode === 'model' ? `Let's learn. ${wordText}.` : wordText;
    return this.preview.speak(voice, this.profile.remoteVoiceConsent, text, this.profile.narrationVolume ?? 1, rate);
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
