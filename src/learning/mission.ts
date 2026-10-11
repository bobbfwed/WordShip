import defaults from '../../default-config.json';
import { ActiveClock } from '../platform/flight';
import { decoysFor, seededRandom, shuffle, WordScheduler } from './words';
import type { InputMode, PracticeEvent, ProgressRepository, Session } from './records';
import type { Profile, Word } from '../storage/repository';
import { getMissionMinutes } from './settings';
import { localDate } from './dates';
import { mathChallenge, soundChallenge, type AnswerOption, type MissionTarget, type PhonicsItem } from './challenges';
import { subjectAt, type Subject, type SubjectSettings } from './subjects';
import type { Loadout } from './progression';

export type Phase = 'loading' | 'announce' | 'choice' | 'assist' | 'saving' | 'feedback' | 'burst' | 'rescue' | 'landing' | 'ended';
export type SpeechMode = 'prompt' | 'model' | 'correction' | 'confirmation';
export interface MissionAudio { play(word: MissionTarget, mode: SpeechMode, rate?: number): Promise<void>; cancel(): void }
export type MissionPlan = { subjects: Subject[]; settings: SubjectSettings; phonics: PhonicsItem[]; ability?: Loadout['power'] };
export type MissionSnapshot = {
  phase: Phase; promptId: string; target: MissionTarget | null; options: AnswerOption[]; modeled: boolean; revealed: boolean;
  subject: Subject; instruction: string;
  assisted: boolean; paused: boolean; speaking: boolean; shields: number; power: number; queuedPower: boolean;
  nova: number; ability: NonNullable<Loadout['power']>; effect: Loadout['power'] | null; stars: number; lifetimeStars: number; remainingSeconds: number; activeMs: number;
  supportOffered: boolean; audioError: string; saveError: string; attempt: number; endReason: string | null;
};

export class CaptureDwell {
  private choice: string | null = null;
  private elapsed = 0;
  update(choice: string | null, delta: number): string | null {
    if (choice !== this.choice) { this.choice = choice; this.elapsed = 0; }
    if (choice) this.elapsed += delta;
    else this.elapsed = 0;
    if (this.elapsed >= defaults.gameplay.captureDwellMs) { const result = this.choice; this.reset(); return result; }
    return null;
  }
  get progress(): number { return this.elapsed / defaults.gameplay.captureDwellMs; }
  reset(): void { this.choice = null; this.elapsed = 0; }
}

export class WordMission {
  readonly session: Session;
  readonly durationMs: number;
  private readonly clock: ActiveClock;
  private readonly scheduler: WordScheduler;
  private readonly random: () => number;
  private readonly listeners = new Set<(snapshot: MissionSnapshot) => void>();
  private readonly pauses = new Set<string>();
  private state: MissionSnapshot;
  private phaseAt = 0;
  private choiceAt = 0;
  private lastSecond = -1;
  private generation = 0;
  private retrySpeech = false;
  private speechMode: SpeechMode = 'prompt';
  private speechRate: number = defaults.audio.normalSpeechRate;
  private lastAudio: Promise<void> = Promise.resolve();
  private pending?: () => Promise<void>;
  private writing = false;
  private finishRequested?: string;
  private damageAt = -Infinity;
  private rescueReturn: 'choice' | 'assist' | 'burst' = 'choice';
  private promptCompleted = false;
  private previousMath?: string;
  private lastSounds: string[] = [];
  private readonly taughtSounds: Set<string>;
  private effectUntil = 0;

  constructor(private readonly pool: Word[], private readonly profile: Profile,
    private readonly repository: ProgressRepository, private readonly audio: MissionAudio,
    history: PracticeEvent[], lifetimeStars: number, today: string, seed: number,
    private readonly now: () => number = () => performance.now(), private readonly calendar: () => Date = () => new Date(),
    private readonly plan?: MissionPlan) {
    if (plan && (!plan.subjects.length || new Set(plan.subjects).size !== plan.subjects.length || plan.subjects.some(subject => !plan.settings.enabled[subject] || plan.settings.weights[subject] <= 0))) throw new Error('Choose enabled subjects with positive practice weights.');
    this.durationMs = getMissionMinutes(profile.missionMinutes) * 60000;
    this.random = seededRandom(seed);
    this.clock = new ActiveClock(now);
    this.clock.setPaused('loading', true);
    this.scheduler = new WordScheduler(pool, new Set(), this.random, today,
      history.filter(event => event.profileId === profile.id && event.subject === 'words'), profile.timezone);
    this.taughtSounds = new Set(history.filter(event => event.profileId === profile.id && event.subject === 'phonics'
      && ['modeled_completion', 'independent_correct', 'assisted_correct'].includes(event.outcome)).map(event => event.contentId));
    this.session = { id: crypto.randomUUID(), profileId: profile.id, seed, plannedSubjects: plan?.subjects ?? ['words'], activeDurationMs: 0,
      plannedDurationMs: this.durationMs, startedAt: calendar().toISOString(), endedAt: null, endReason: null, completedPromptCount: 0 };
    this.state = { phase: 'loading', promptId: '', target: null, options: [], modeled: false, revealed: false, subject: 'words', instruction: 'Listen and collect',
      assisted: false, paused: false, speaking: false, shields: 3, power: 0, queuedPower: false, nova: 0,
      ability: plan?.ability ?? 'nova', effect: null, stars: 0, lifetimeStars, remainingSeconds: this.durationMs / 1000, activeMs: 0, supportOffered: false,
      audioError: '', saveError: '', attempt: 0, endReason: null };
  }

  snapshot(): MissionSnapshot { return { ...this.state, options: [...this.state.options] }; }
  subscribe(callback: (snapshot: MissionSnapshot) => void): () => void {
    this.listeners.add(callback); callback(this.snapshot()); return () => { this.listeners.delete(callback); };
  }
  private emit(): void { this.state.paused = this.pauses.size > 0; for (const listener of this.listeners) listener(this.snapshot()); }

  async start(): Promise<void> {
    if (this.state.phase !== 'loading') return;
    this.pending = async () => {
      await this.repository.saveSession(this.session);
      this.clock.setPaused('loading', false);
      this.next();
    };
    await this.retrySave();
  }

  private next(): void {
    this.promptCompleted = false;
    const subject = this.plan ? subjectAt(this.plan.subjects, this.plan.settings, this.durationMs, this.clock.tick()) : 'words';
    let target: MissionTarget, options: AnswerOption[], teach = false, instruction = 'Listen and collect';
    if (subject === 'math') {
      const challenge = mathChallenge(this.plan!.settings, this.random, this.previousMath);
      ({ target, options, instruction } = challenge); this.previousMath = target.id;
    } else if (subject === 'phonics') {
      const pool = this.plan!.phonics.filter(item => item.enabled && item.approved && item.audioRef);
      const cooled = pool.filter(item => !this.lastSounds.includes(item.id));
      const candidates = cooled.length ? cooled : pool.filter(item => item.id !== this.lastSounds.at(-1));
      const available = candidates.length ? candidates : pool;
      const item = available[Math.floor(this.random() * available.length)];
      if (!item) throw new Error('No approved sound recordings are available.');
      const challenge = soundChallenge(item, pool, this.random, !this.taughtSounds.has(item.id));
      ({ target, options, instruction } = challenge); teach = challenge.modeled;
      this.lastSounds = [...this.lastSounds.filter(id => id !== item.id), item.id].slice(-2);
    } else {
      const challenge = this.scheduler.next(localDate(this.calendar(), this.profile.timezone)); target = challenge.target;
      const decoys = decoysFor(target, this.pool, false); teach = challenge.modeled || !decoys.length;
      options = teach ? [target] : shuffle([target, decoys[Math.floor(this.random() * decoys.length)]], this.random);
    }
    this.state = { ...this.state, phase: 'announce', promptId: crypto.randomUUID(), target,
      options, subject, instruction,
      modeled: teach, revealed: teach, assisted: teach, attempt: 0, supportOffered: false, audioError: '' };
    this.clock.setPaused('assist', teach);
    this.choiceAt = this.clock.tick();
    this.speak(teach ? 'model' : 'prompt');
  }

  private speak(mode: SpeechMode, rate = mode === 'model' || mode === 'correction'
    ? defaults.audio.supportedSpeechRate : defaults.audio.normalSpeechRate): void {
    if (!this.state.target || this.state.phase === 'ended' || this.state.phase === 'landing') return;
    const generation = ++this.generation;
    this.audio.cancel();
    this.speechMode = mode;
    this.speechRate = rate;
    this.state.speaking = true; this.state.audioError = '';
    this.clock.setPaused('audio-recovery', false);
    const phase = this.state.phase;
    this.lastAudio = this.audio.play(this.state.target, mode, rate).then(() => {
      if (generation !== this.generation) return;
      this.state.speaking = false;
      if (phase === 'announce' && this.state.phase === 'announce') {
        this.state.phase = this.state.revealed ? 'assist' : 'choice';
        this.choiceAt = this.clock.tick();
      }
      this.emit();
    }).catch(() => {
      if (generation !== this.generation || this.state.phase === 'ended' || this.state.phase === 'landing') return;
      this.state.speaking = false;
      this.state.audioError = 'The instruction could not play. Replay to try again, or finish now.';
      this.clock.setPaused('audio-recovery', true);
      this.emit();
    });
    this.emit();
  }

  replay(): void {
    if (!['announce', 'choice', 'assist', 'feedback'].includes(this.state.phase)) return;
    if (this.state.phase !== 'feedback') this.state.phase = 'announce';
    this.replays++;
    this.speak(this.state.phase === 'feedback' ? 'confirmation' : this.state.revealed ? 'model' : 'prompt', defaults.audio.supportedSpeechRate);
  }
  private replays = 0;

  readingHelp(): void {
    if (!['choice', 'assist'].includes(this.state.phase) || this.promptCompleted) return;
    // Hearing any candidate is listening help, without revealing which answer is correct.
    this.state.assisted = true;
    this.emit();
  }

  help(): void {
    if (!this.inputEnabled || !['choice', 'assist'].includes(this.state.phase)) return;
    this.state.revealed = true; this.state.assisted = true; this.state.phase = 'announce';
    this.clock.setPaused('assist', true);
    this.speak('model');
  }

  pause(reason: string, paused: boolean): void {
    if (paused === this.pauses.has(reason)) return;
    this.clock.setPaused(reason, paused);
    if (paused) {
      this.pauses.add(reason);
      if (this.state.speaking) {
        this.generation++; this.audio.cancel(); this.state.speaking = false; this.retrySpeech = true;
      }
    } else this.pauses.delete(reason);
    if (!this.pauses.size && this.retrySpeech) { this.retrySpeech = false; this.speak(this.speechMode, this.speechRate); }
    this.emit();
  }

  get inputEnabled(): boolean {
    return !this.pauses.size && !this.state.speaking && !this.state.audioError && ['choice', 'assist', 'burst'].includes(this.state.phase);
  }

  get pageSpeechOnlyPause(): boolean { return this.pauses.size === 1 && this.pauses.has('page-speech'); }

  private event(choice: AnswerOption | null, inputMode: InputMode, outcome: PracticeEvent['outcome']): PracticeEvent {
    return { eventId: crypto.randomUUID(), profileId: this.profile.id, deviceId: this.profile.deviceId ?? 'legacy-device',
      sessionId: this.session.id, promptId: this.state.promptId, contentId: this.state.target!.id,
      subject: this.state.subject, phase: this.state.phase, attemptIndex: this.state.attempt, choice: choice?.normalizedText ?? null,
      firstChoice: this.state.attempt === 0 && !this.state.assisted && this.state.options.length > 1,
      priorHelp: this.state.assisted, replayCount: this.replays, inputMode, outcome,
      timestamp: this.calendar().toISOString(), activeMs: this.clock.tick() };
  }

  async capture(choiceId: string, inputMode: InputMode): Promise<void> {
    this.tick();
    if (!this.inputEnabled || !['choice', 'assist'].includes(this.state.phase)) return;
    const choice = this.state.options.find(word => word.id === choiceId);
    if (!choice || !this.state.target) return;
    const correct = choice.id === this.state.target.id;
    const outcome = correct ? this.state.modeled ? 'modeled_completion' : this.state.assisted ? 'assisted_correct' : 'independent_correct'
      : this.state.assisted ? 'assisted_incorrect' : 'independent_incorrect';
    const event = this.event(choice, inputMode, outcome);
    this.state.phase = 'saving'; this.clock.setPaused('storage', true); this.emit();
    this.pending = async () => {
      const inventory = await this.repository.savePractice(event, correct);
      if (event.subject === 'words') this.scheduler.observe(event);
      else if (event.subject === 'phonics' && correct) this.taughtSounds.add(event.contentId);
      this.state.lifetimeStars = inventory.lifetimeStars;
      this.clock.setPaused('storage', false);
      if (correct) {
        this.promptCompleted = true;
        this.state.stars++; this.session.completedPromptCount++;
        this.state.shields = Math.min(3, this.state.shields + 1);
        this.state.power = Math.min(3, this.state.power + 1);
        this.clock.setPaused('assist', false);
        this.state.phase = 'feedback'; this.phaseAt = this.clock.tick();
        if (!this.finishRequested) this.speak('confirmation');
      } else {
        if (this.state.attempt === 0) this.state.shields = Math.max(0, this.state.shields - 1);
        this.state.attempt++; this.state.assisted = true;
        this.state.revealed ||= this.state.attempt >= 2;
        this.state.options = shuffle(this.state.options, this.random);
        this.clock.setPaused('assist', this.state.revealed);
        if (!this.state.shields) this.rescue(this.state.revealed ? 'assist' : 'choice');
        else { this.state.phase = 'announce'; if (!this.finishRequested) this.speak(this.state.revealed ? 'model' : 'correction'); }
      }
      this.emit();
    };
    await this.retrySave();
  }

  async retrySave(): Promise<void> {
    if (!this.pending || this.writing) return;
    const action = this.pending;
    this.writing = true; this.state.saveError = ''; this.emit();
    try { await action(); if (this.pending === action) this.pending = undefined; }
    catch { this.state.saveError = 'Could not save. Your progress is kept here. Retry saving before closing this tab.'; }
    finally {
      this.writing = false; this.emit();
      if (this.pending && this.pending !== action) void this.retrySave();
      else if (!this.pending && this.finishRequested) { const reason = this.finishRequested; this.finishRequested = undefined; void this.end(reason); }
    }
  }

  power(): void {
    if (this.state.power < 3 || this.pauses.size || ['landing', 'ended'].includes(this.state.phase)) return;
    if (this.state.phase === 'burst') this.activatePower();
    else this.state.queuedPower = true;
    this.emit();
  }
  private activatePower(): void {
    this.state.power = 0; this.state.queuedPower = false;
    if (this.state.ability === 'nova') this.state.nova++;
    else { this.state.effect = this.state.ability; this.effectUntil = this.clock.tick() + 6000; }
  }

  combatHit(): void {
    const elapsed = this.clock.tick();
    if (this.state.phase !== 'burst' || this.pauses.size || elapsed - this.damageAt < defaults.gameplay.combatDamageCooldownMs) return;
    if (this.state.effect === 'shield' && elapsed < this.effectUntil) return;
    this.damageAt = elapsed; this.state.shields = Math.max(0, this.state.shields - 1);
    if (!this.state.shields) this.rescue('burst');
    this.emit();
  }
  private rescue(next: 'choice' | 'assist' | 'burst'): void {
    this.rescueReturn = next; this.state.phase = 'rescue';
    this.clock.setPaused('assist', false); this.phaseAt = this.clock.tick(); this.emit();
  }

  tick(): void {
    const elapsed = Math.min(this.durationMs, this.clock.tick());
    this.state.activeMs = elapsed;
    if (this.state.effect && elapsed >= this.effectUntil) { this.state.effect = null; this.emit(); }
    this.state.remainingSeconds = Math.max(0, Math.ceil((this.durationMs - elapsed) / 1000));
    if (elapsed >= this.durationMs && !['landing', 'ended'].includes(this.state.phase)) { void this.end('time_complete'); return; }
    if (!this.pauses.size && !this.state.audioError) {
      if (this.state.phase === 'feedback' && !this.state.speaking && elapsed - this.phaseAt >= 600) {
        this.state.phase = 'burst'; this.phaseAt = elapsed;
        if (this.state.queuedPower && this.state.power === 3) this.activatePower();
        this.emit();
      } else if (this.state.phase === 'burst' && elapsed - this.phaseAt >= defaults.gameplay.combatBurstMs) {
        this.replays = 0; this.next();
      } else if (this.state.phase === 'rescue' && elapsed - this.phaseAt >= 1400) {
        this.state.shields = 3;
        if (this.rescueReturn === 'burst') { this.state.phase = 'burst'; this.phaseAt = elapsed; }
        else { this.state.revealed = true; this.state.assisted = true; this.state.phase = 'announce'; this.clock.setPaused('assist', true); this.speak('model'); }
        this.emit();
      }
      if (this.state.phase === 'choice' && elapsed - this.choiceAt >= defaults.gameplay.offerSupportAfterMs && !this.state.supportOffered) {
        this.state.supportOffered = true; this.emit();
      }
    }
    if (this.lastSecond !== this.state.remainingSeconds) { this.lastSecond = this.state.remainingSeconds; this.emit(); }
  }

  async end(reason = 'finished_early'): Promise<void> {
    if (['landing', 'ended'].includes(this.state.phase)) return;
    if (this.state.phase === 'saving' || this.writing) { this.finishRequested = reason; return; }
    const unresolved = this.state.target && !this.promptCompleted;
    const event = unresolved ? this.event(null, 'system', reason === 'time_complete' ? 'mission_end_unanswered' : 'user_skipped') : undefined;
    if (event) event.firstChoice = false;
    this.generation++; this.state.phase = 'landing'; this.state.options = []; this.state.endReason = reason;
    this.clock.setPaused('landing', true);
    if (reason !== 'time_complete') this.audio.cancel();
    this.emit();
    const remainingAudio = this.lastAudio;
    this.pending = async () => {
      if (event) await this.repository.savePractice(event, false);
      await this.repository.saveSession({ ...this.session, activeDurationMs: Math.min(this.durationMs, this.clock.tick()),
        endedAt: this.calendar().toISOString(), endReason: reason });
      await remainingAudio;
      this.state.speaking = false; this.state.phase = 'ended'; this.emit();
    };
    await this.retrySave();
  }

  dispose(): void { this.generation++; this.audio.cancel(); this.listeners.clear(); }
}
