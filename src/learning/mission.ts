import defaults from '../../default-config.json';
import { ActiveClock } from '../platform/flight';
import { decoysFor, seededRandom, shuffle, WordScheduler } from './words';
import type { InputMode, PracticeEvent, ProgressRepository, Session } from './records';
import type { Profile, Word } from '../storage/repository';
import { localDate } from './dates';
import { mathChallenge, soundChallenge, type AnswerOption, type MissionTarget, type PhonicsItem } from './challenges';
import { missionComposition, questionSequence, subjectSettings, type MissionBlock, type Subject, type SubjectSettings } from './subjects';
import { eligibleFirstChoice } from './review';
import type { Loadout } from './progression';
import { newSpelling, spellingCharacter, type SpellingState } from './spelling';
import { canonicalItemId } from './progression';
import { FinalBattle, type FinalBattleStage } from './finalBattle';

export type Phase = 'loading' | 'announce' | 'choice' | 'assist' | 'spelling-timeout' | 'saving' | 'feedback' | 'burst' | 'rescue' | 'landing' | 'ended';
export type SpeechMode = 'prompt' | 'model' | 'correction' | 'confirmation';
export interface MissionAudio { play(word: MissionTarget, mode: SpeechMode, rate?: number): Promise<void>; cancel(): void; spellingError?(): void }
export type MissionPlan = { subjects: Subject[]; settings: SubjectSettings; phonics: PhonicsItem[]; ability?: Loadout['power']; composition?: MissionBlock[]; combatBurstMs?: number; playSessionId?: string };
export type MissionSnapshot = {
  phase: Phase; promptId: string; target: MissionTarget | null; options: AnswerOption[]; modeled: boolean; revealed: boolean;
  subject: Subject; instruction: string;
  assisted: boolean; paused: boolean; speaking: boolean; shields: number; power: number; queuedPower: boolean;
  nova: number; ability: NonNullable<Loadout['power']>; effect: Loadout['power'] | null; stars: number; lifetimeStars: number; completedQuestions: number; totalQuestions: number; mathVisuals: boolean; activeMs: number;
  combatDamageCount: number;
  finalBattle?: { stage: FinalBattleStage; elapsedMs: number; bossHealth: number; bossMaxHealth: number };
  supportOffered: boolean; audioError: string; saveError: string; attempt: number; endReason: string | null;
  spelling?: SpellingState;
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
  private readonly questions: Subject[];
  private readonly taughtWords = new Set<string>();
  private readonly correctWords = new Map<string, number>();
  private readonly clock: ActiveClock;
  private readonly scheduler: WordScheduler;
  private readonly spellingScheduler: WordScheduler;
  private readonly spellingClock: ActiveClock;
  private spellingRoundAt = 0;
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
  private readonly finale = new FinalBattle();
  private finaleStarted = false;
  private bossHealth = 0;
  private bossMaxHealth = 0;
  private finaleRescueAt = 0;
  private finaleRescueMs = 0;
  private salvagePending = false;

  constructor(private readonly pool: Word[], private readonly profile: Profile,
    private readonly repository: ProgressRepository, private readonly audio: MissionAudio,
    history: PracticeEvent[], lifetimeStars: number, today: string, seed: number,
    private readonly now: () => number = () => performance.now(), private readonly calendar: () => Date = () => new Date(),
    private readonly plan?: MissionPlan) {
    const settings = subjectSettings(plan?.settings ?? profile.subjects);
    if (plan && (!plan.subjects.length || new Set(plan.subjects).size !== plan.subjects.length || plan.subjects.some(subject => !settings.enabled[subject] || settings.weights[subject] <= 0))) throw new Error('Choose enabled subjects with positive practice weights.');
    const composition = missionComposition(plan?.composition ?? profile.missionComposition);
    this.questions = questionSequence(composition, plan?.subjects ?? ['words']);
    if (!this.questions.length) throw new Error('Choose at least one question for this mission.');
    this.random = seededRandom(seed);
    this.clock = new ActiveClock(now);
    this.clock.setPaused('loading', true);
    this.spellingClock = new ActiveClock(now);
    this.spellingClock.setPaused('inactive', true);
    this.scheduler = new WordScheduler(pool, this.taughtWords, this.random, today,
      history.filter(event => event.profileId === profile.id && event.subject === 'words'), profile.timezone);
    this.spellingScheduler = new WordScheduler(pool, new Set<string>(), seededRandom(seed ^ 0x5350454c), today,
      history.filter(event => event.profileId === profile.id && event.subject === 'spelling'), profile.timezone);
    const decisions = new Set<string>();
    for (const event of history) {
      const key = JSON.stringify([event.sessionId, event.promptId, event.attemptIndex]);
      if (event.profileId !== profile.id || event.subject !== 'words' || event.outcome !== 'independent_correct' || !eligibleFirstChoice(event) || decisions.has(key)) continue;
      decisions.add(key); this.correctWords.set(event.contentId, (this.correctWords.get(event.contentId) ?? 0) + 1);
    }
    this.taughtSounds = new Set(history.filter(event => event.profileId === profile.id && event.subject === 'phonics'
      && ['modeled_completion', 'independent_correct', 'assisted_correct'].includes(event.outcome)).map(event => event.contentId));
    this.session = { id: crypto.randomUUID(), profileId: profile.id, playSessionId: plan?.playSessionId, seed, plannedSubjects: plan?.subjects ?? ['words'], activeDurationMs: 0,
      plannedQuestionCount: this.questions.length, plannedComposition: composition.filter(block => (plan?.subjects ?? ['words']).includes(block.subject)),
      startedAt: calendar().toISOString(), endedAt: null, endReason: null, completedPromptCount: 0 };
    this.state = { phase: 'loading', promptId: '', target: null, options: [], modeled: false, revealed: false, subject: 'words', instruction: 'Listen and collect',
      assisted: false, paused: false, speaking: false, shields: 3, power: 0, queuedPower: false, nova: 0,
      ability: plan?.ability ?? 'nova', effect: null, stars: 0, lifetimeStars, completedQuestions: 0, totalQuestions: this.questions.length,
      mathVisuals: plan?.settings.mathVisuals !== false, activeMs: 0, supportOffered: false,
      combatDamageCount: 0,
      audioError: '', saveError: '', attempt: 0, endReason: null };
  }

  snapshot(): MissionSnapshot { return { ...this.state, options: [...this.state.options], spelling: this.state.spelling ? { ...this.state.spelling } : undefined }; }
  subscribe(callback: (snapshot: MissionSnapshot) => void): () => void {
    this.listeners.add(callback); callback(this.snapshot()); return () => { this.listeners.delete(callback); };
  }
  private emit(): void {
    this.state.paused = this.pauses.size > 0;
    this.spellingClock.setPaused('inactive', this.state.subject !== 'spelling' || !this.inputEnabled
      || !['choice', 'assist'].includes(this.state.phase) || Boolean(this.state.spelling?.timedOut));
    for (const listener of this.listeners) listener(this.snapshot());
  }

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
    if (this.session.completedPromptCount >= this.questions.length) { void this.end('questions_complete'); return; }
    this.promptCompleted = false;
    const subject = this.questions[this.session.completedPromptCount];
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
    } else if (subject === 'spelling') {
      const challenge = this.spellingScheduler.next(localDate(this.calendar(), this.profile.timezone));
      target = { ...challenge.target, subject: 'spelling' }; options = []; instruction = 'Listen and spell';
    } else {
      const challenge = this.scheduler.next(localDate(this.calendar(), this.profile.timezone)); target = challenge.target;
      const successes = this.correctWords.get(target.id) ?? 0;
      const decoys = decoysFor(target, this.pool.filter(word => this.taughtWords.has(word.id)), successes >= 2);
      teach = challenge.modeled || !decoys.length;
      options = teach ? [target] : shuffle([target, ...shuffle(decoys, this.random).slice(0, Math.min(3, 1 + successes))], this.random);
    }
    this.state = { ...this.state, phase: 'announce', promptId: crypto.randomUUID(), target,
      options, subject, instruction,
      modeled: teach, revealed: teach, assisted: teach || subject === 'math' && this.state.mathVisuals, attempt: 0, supportOffered: false, audioError: '',
      spelling: subject === 'spelling' ? newSpelling(target.normalizedText) : undefined };
    this.spellingRoundAt = this.spellingClock.tick();
    this.clock.setPaused('spelling-timeout', false);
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
      firstChoice: this.state.attempt === 0 && !this.state.assisted && (this.state.subject === 'spelling' || this.state.options.length > 1),
      priorHelp: this.state.assisted, replayCount: this.replays, inputMode, outcome,
      timestamp: this.calendar().toISOString(), activeMs: this.clock.tick(),
      ...(this.state.spelling ? { spelling: { correctPrefix: this.state.spelling.correctPrefix, mistakes: this.state.spelling.mistakes,
        timeouts: this.state.spelling.timeouts, timeLimitMs: this.state.spelling.timeLimitMs } } : {}) };
  }

  async typeSpelling(key: string): Promise<void> {
    this.tick();
    const spelling = this.state.spelling;
    if (this.state.subject !== 'spelling' || !spelling || !this.state.target || !this.inputEnabled
      || !['choice', 'assist'].includes(this.state.phase) || spelling.timedOut) return;
    if (key === 'Backspace') { spelling.correctPrefix = spelling.correctPrefix.slice(0, -1); spelling.lastMistake = ''; this.emit(); return; }
    const character = spellingCharacter(key);
    if (!character) return;
    this.resetSpellingTimer();
    if (character === this.state.target.normalizedText[spelling.correctPrefix.length]) {
      spelling.correctPrefix += character; spelling.lastMistake = '';
      if (spelling.correctPrefix.length < spelling.totalLetters) { this.emit(); return; }
      await this.recordResponse(this.event(this.state.target, 'keyboard', this.state.revealed ? 'modeled_completion'
        : this.state.assisted ? 'assisted_correct' : 'independent_correct'), true);
    } else {
      spelling.mistakes++; spelling.lastMistake = character; this.audio.spellingError?.();
      const choice = { id: 'typed-letter', normalizedText: spelling.correctPrefix + character, displayText: character };
      await this.recordResponse(this.event(choice, 'keyboard', this.state.assisted ? 'assisted_incorrect' : 'independent_incorrect'), false);
    }
  }

  retrySpelling(): void {
    if (this.state.phase !== 'spelling-timeout' || this.pauses.size || !this.state.spelling || this.state.saveError) return;
    this.state.spelling.timedOut = false; this.state.spelling.lastMistake = '';
    this.resetSpellingTimer(this.state.spelling.correctPrefix.length === 0);
    this.clock.setPaused('spelling-timeout', false);
    this.state.phase = 'announce'; this.speak(this.state.revealed ? 'model' : 'prompt');
  }

  private resetSpellingTimer(firstLetter = false): void {
    const spelling = this.state.spelling!;
    spelling.timeLimitMs = defaults.spelling.millisecondsPerLetter + (firstLetter ? defaults.spelling.firstLetterExtraMs : 0);
    spelling.remainingMs = spelling.timeLimitMs;
    this.spellingRoundAt = this.spellingClock.tick();
  }

  async capture(choiceId: string, inputMode: InputMode): Promise<void> {
    this.tick();
    if (this.state.subject === 'spelling' || !this.inputEnabled || !['choice', 'assist'].includes(this.state.phase)) return;
    const choice = this.state.options.find(word => word.id === choiceId);
    if (!choice || !this.state.target) return;
    const correct = choice.id === this.state.target.id;
    const outcome = correct ? this.state.modeled ? 'modeled_completion' : this.state.assisted ? 'assisted_correct' : 'independent_correct'
      : this.state.assisted ? 'assisted_incorrect' : 'independent_incorrect';
    await this.recordResponse(this.event(choice, inputMode, outcome), correct);
  }

  private async recordResponse(event: PracticeEvent, correct: boolean): Promise<void> {
    this.state.phase = 'saving'; this.clock.setPaused('storage', true); this.emit();
    this.pending = async () => {
      const inventory = await this.repository.savePractice(event, correct);
      if (event.subject === 'words') {
        this.scheduler.observe(event);
        if (event.outcome === 'independent_correct' && eligibleFirstChoice(event)) this.correctWords.set(event.contentId, (this.correctWords.get(event.contentId) ?? 0) + 1);
      }
      else if (event.subject === 'phonics' && correct) this.taughtSounds.add(event.contentId);
      else if (event.subject === 'spelling') this.spellingScheduler.observe(event);
      this.state.lifetimeStars = inventory.lifetimeStars;
      this.clock.setPaused('storage', false);
      if (correct) {
        this.promptCompleted = true;
        this.state.stars++; this.session.completedPromptCount++;
        this.state.completedQuestions = this.session.completedPromptCount;
        this.state.shields = Math.min(3, this.state.shields + 1);
        this.state.power = Math.min(3, this.state.power + 1);
        this.clock.setPaused('assist', false);
        this.state.phase = 'feedback'; this.phaseAt = this.clock.tick();
        if (!this.finishRequested) this.speak('confirmation');
      } else if (event.subject === 'spelling') {
        this.state.attempt++; this.state.assisted = true;
        this.state.phase = event.outcome === 'timed_out' ? 'spelling-timeout' : this.state.revealed ? 'assist' : 'choice';
        this.clock.setPaused('spelling-timeout', event.outcome === 'timed_out');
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
    const ability = canonicalItemId('power', this.state.ability ?? 'nova');
    this.state.ability = ability;
    // Keep the three established utility powers on their existing behavior while
    // the canonical Pulse IDs drive their combat-only patterns.
    if (ability.startsWith('pulse.')) this.state.nova++;
    this.state.effect = ability.startsWith('pulse.') ? ability : ability.startsWith('power.') ? ability.slice('power.'.length) : ability;
    this.effectUntil = this.clock.tick() + 6000;
  }

  combatHit(): void {
    const elapsed = this.clock.tick();
    if (this.state.phase !== 'burst' || this.pauses.size || elapsed - this.damageAt < defaults.gameplay.combatDamageCooldownMs) return;
    if (this.state.effect === 'shield' && elapsed < this.effectUntil) return;
    this.damageAt = elapsed; this.state.shields = Math.max(0, this.state.shields - 1);
    this.state.combatDamageCount++;
    if (!this.state.shields) this.rescue('burst');
    this.emit();
  }
  private rescue(next: 'choice' | 'assist' | 'burst'): void {
    if (this.finaleStarted) this.finaleRescueAt = this.clock.tick();
    this.rescueReturn = next; this.state.phase = 'rescue';
    this.clock.setPaused('assist', false); this.phaseAt = this.clock.tick(); this.emit();
  }

  tick(): void {
    const elapsed = this.clock.tick();
    this.state.activeMs = elapsed;
    const spelling = this.state.spelling;
    if (spelling && this.state.subject === 'spelling' && ['choice', 'assist'].includes(this.state.phase)) {
      const remaining = Math.max(0, spelling.timeLimitMs - (this.spellingClock.tick() - this.spellingRoundAt));
      const changed = Math.ceil(remaining / 1000) !== Math.ceil(spelling.remainingMs / 1000);
      spelling.remainingMs = remaining;
      if (remaining === 0 && this.inputEnabled && !spelling.timedOut) {
        spelling.timedOut = true; spelling.timeouts++;
        const event = this.event(null, 'system', 'timed_out'); event.firstChoice = false;
        void this.recordResponse(event, false);
      } else if (changed) this.emit();
    }
    if (this.state.effect && elapsed >= this.effectUntil) { this.state.effect = null; this.emit(); }
    if (!this.pauses.size && !this.state.audioError) {
      if (this.state.phase === 'feedback' && !this.state.speaking && elapsed - this.phaseAt >= 600) {
        this.state.phase = 'burst'; this.phaseAt = elapsed;
        if (this.session.completedPromptCount >= this.questions.length && !this.finaleStarted) {
          this.finaleStarted = true; this.finale.start(elapsed);
          this.updateFinalBattle(elapsed);
        }
        if (this.state.queuedPower && this.state.power === 3) this.activatePower();
        this.emit();
      } else if (this.state.phase === 'burst' && this.finaleStarted) {
        this.updateFinalBattle(elapsed);
        if (this.state.finalBattle?.stage === 'complete') void this.end('questions_complete');
      } else if (this.state.phase === 'burst' && elapsed - this.phaseAt >= (this.plan?.combatBurstMs ?? defaults.gameplay.combatBurstMs)
        + (this.state.subject === 'spelling' ? defaults.spelling.combatTransitionExtraMs : 0)) {
        this.replays = 0;
        if (this.session.completedPromptCount >= this.questions.length) void this.end('questions_complete');
        else this.next();
      } else if (this.state.phase === 'rescue' && elapsed - this.phaseAt >= 1400) {
        this.state.shields = 3;
        if (this.rescueReturn === 'burst') {
          if (this.finaleStarted) this.finaleRescueMs += Math.max(0, elapsed - this.finaleRescueAt);
          this.state.phase = 'burst'; this.phaseAt = elapsed;
        }
        else { this.state.revealed = true; this.state.assisted = true; this.state.phase = 'announce'; this.clock.setPaused('assist', true); this.speak('model'); }
        this.emit();
      }
      if (this.state.phase === 'choice' && elapsed - this.choiceAt >= defaults.gameplay.offerSupportAfterMs && !this.state.supportOffered) {
        this.state.supportOffered = true; this.emit();
      }
    }
    if (this.lastSecond !== Math.floor(elapsed / 1000)) { this.lastSecond = Math.floor(elapsed / 1000); this.emit(); }
  }

  private updateFinalBattle(elapsed: number): void {
    const time = elapsed - this.finaleRescueMs;
    this.state.finalBattle = { stage: this.finale.stage(time), elapsedMs: this.finale.elapsed(time),
      bossHealth: this.bossHealth, bossMaxHealth: this.bossMaxHealth };
  }

  setBossHealth(health: number): void {
    if (!this.finaleStarted || this.state.phase !== 'burst' || this.pauses.size || this.state.finalBattle?.stage !== 'boss') return;
    if (!this.bossMaxHealth && Number.isFinite(health) && health > 0) this.bossMaxHealth = Math.ceil(health);
    this.bossHealth = Math.max(0, Math.min(this.bossMaxHealth, Number.isFinite(health) ? Math.ceil(health) : this.bossHealth));
    if (this.bossMaxHealth && this.bossHealth === 0) this.finale.defeatBoss(this.clock.tick() - this.finaleRescueMs);
    this.updateFinalBattle(this.clock.tick()); this.emit();
  }

  setSalvagePending(pending: boolean): void {
    this.salvagePending = pending;
    if (!pending && this.finishRequested && !this.writing) {
      const reason = this.finishRequested; this.finishRequested = undefined; void this.end(reason);
    }
  }

  async end(reason = 'finished_early'): Promise<void> {
    if (['landing', 'ended'].includes(this.state.phase)) return;
    if (this.salvagePending) { this.finishRequested = reason; return; }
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
      await this.repository.saveSession({ ...this.session, activeDurationMs: this.clock.tick(),
        endedAt: this.calendar().toISOString(), endReason: reason });
      await remainingAudio;
      this.state.speaking = false; this.state.phase = 'ended'; this.emit();
    };
    await this.retrySave();
  }

  dispose(): void { this.generation++; this.audio.cancel(); this.listeners.clear(); }
}
