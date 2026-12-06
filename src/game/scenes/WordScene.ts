import Phaser from 'phaser';
import { fourChoiceMaxWidths, podLayout } from '../podLayout';
import { WordMission, CaptureDwell, type MissionSnapshot } from '../../learning/mission';
import { seededRandom } from '../../learning/words';
import { clampShip, MISSION_BOUNDS, relativeDrag, steer, type Point } from '../../platform/flight';
import type { InputMode } from '../../learning/records';
import type { WordAudio } from '../../audio/words';
import type { Loadout } from '../../learning/progression';
import { canonicalItemId } from '../../learning/progression';
import { CombatPatterns, pulseFrameIndex, pulseFramePath, PULSE_IDS, type PulseId, type WeaponId, weaponCombatDifficulty, weaponProjectilePath } from '../../expansion/combat';
import { createMapLayers, drawScenery, formationPoint, loadMapLayers, parallaxRates } from '../scenery';
import { createTrailEmitter, queueTrailAsset, type TrailEmitterHandle } from '../../expansion/trails';
import { createShipContainer, queueShipLayers } from '../../expansion/shipRenderer';
import { consumeCombatDamage, shouldShakeForCombatDamage } from '../damageFeedback';
import { SalvagePickups, type CollectedSalvage } from '../salvagePickups';
import { drawSalvage } from '../drawSalvage';
import { finalBattleTiming } from '../../learning/finalBattle';

type Pod = { id: string; x: number; y: number; targetY: number };
type Enemy = { id: string; image: Phaser.GameObjects.Image; active: boolean; velocity: number; phase: number; kind: number; fireAt: number; hp: number; maxHp: number };
type EnemyShot = { x: number; y: number; vx: number; vy: number; active: boolean };
type Particle = { x: number; y: number; vx: number; vy: number; life: number; color: number };

export class WordScene extends Phaser.Scene {
  private ship!: Phaser.GameObjects.Container;
  private world!: Phaser.GameObjects.Graphics;
  private effects!: Phaser.GameObjects.Graphics;
  private keys?: Record<string, Phaser.Input.Keyboard.Key>;
  private drag?: Point;
  private activePointerId?: number;
  private inputMode: InputMode = 'keyboard';
  private readonly dwell = new CaptureDwell();
  private pods: Pod[] = [];
  private command?: string;
  private commandQuestion = '';
  private captureArmed = false;
  private state: MissionSnapshot;
  private questionKey = '';
  private layoutMessage = '';
  private previousPhase = '';
  private nova = 0;
  private shotAt = 0;
  private visualTime = 0;
  private cosmeticTime = 0;
  private novaAt = -Infinity;
  private lastPulseEffect: string | null = null;
  private readonly combat = new CombatPatterns();
  private projectileSprites: Phaser.GameObjects.Image[] = [];
  private trailEmitter?: TrailEmitterHandle;
  private mapLayers: Phaser.GameObjects.TileSprite[] = [];
  private pulseSprites: Phaser.GameObjects.Image[] = [];
  private combatAssetError = '';
  private burstAt = 0;
  private gateHit = false;
  private gateTravel = 0;
  private readonly scrap = new SalvagePickups();
  private bossSpawned = false;
  private nextWaveAt = 0;
  private rescuer!: Phaser.GameObjects.Image;
  private reportAt = 0;
  private seenCombatDamage = 0;
  private damageFlashUntil = 0;
  private readonly random: () => number;
  private readonly enemies: Enemy[] = [];
  private readonly enemyShots: EnemyShot[] = Array.from({ length: 18 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, active: false }));
  private readonly particles: Particle[] = Array.from({ length: 128 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, life: 0, color: 0 }));
  private readonly stars = Array.from({ length: 100 }, (_, i) => ({ x: (i * 173 + 41) % 720, y: (i * 227 + 93) % 1280, speed: 90 + (i % 4) * 45 }));
  private readonly measurement = document.createElement('canvas').getContext('2d')!;

  constructor(private readonly surface: HTMLElement, private readonly mission: WordMission,
    private readonly audio: WordAudio, private readonly precision: boolean, private readonly reduced: boolean,
    private readonly onReady: () => void, private readonly onError: () => void, private readonly onLayout: (message: string) => void,
    private readonly loadout: Loadout, private readonly screenShake = false,
    private readonly onSalvage: (item: CollectedSalvage) => void = () => {}) {
    super('word-mission'); this.state = mission.snapshot(); this.seenCombatDamage = this.state.combatDamageCount;
    this.random = seededRandom(mission.session.seed ^ 0xA521);
    this.measurement.font = '600 24px "Segoe UI", sans-serif';
  }

  preload(): void {
    this.load.on('loaderror', (file: { key?: string; src?: string }) => { this.combatAssetError = file.src ?? file.key ?? 'selected combat asset'; this.surface.dataset.assetError = this.combatAssetError; this.onError(); });
    queueShipLayers(this, this.loadout, 'mission-ship');
    this.load.svg('drone', '/assets/art/drone.svg', { width: 72, height: 52 });
    this.load.svg('drone-weaver', '/assets/art/drone-weaver.svg', { width: 72, height: 52 });
    this.load.svg('drone-dart', '/assets/art/drone-dart.svg', { width: 72, height: 52 });
    this.load.svg('boss', '/assets/art/boss.svg', { width: 200, height: 142 });
    queueTrailAsset(this, this.loadout.trail, 'mission');
    const weapon = canonicalItemId('weapon', this.loadout.weapon) as WeaponId;
    const pulse = canonicalItemId('power', this.loadout.power ?? 'nova') as PulseId;
    this.load.image('combat-projectile', weaponProjectilePath(weapon));
    loadMapLayers(this, this.loadout.map, 'combat-map');
    if (PULSE_IDS.includes(pulse)) for (let i = 0; i < 6; i++) this.load.image(`combat-pulse-${i}`, pulseFramePath(pulse, i));
  }

  create(): void {
    const mapId = canonicalItemId('map', this.loadout.map);
    this.cameras.main.setBackgroundColor(mapId === 'map.ice-ring' ? '#0b1c32' : mapId === 'map.magma-station' ? '#251725' : '#071228');
    this.world = this.add.graphics();
    this.mapLayers = createMapLayers(this, 'combat-map');
    this.effects = this.add.graphics();
    this.ship = createShipContainer(this, 360, 1080, this.loadout, 'mission-ship').setDepth(3);
    this.trailEmitter = createTrailEmitter(this, this.ship, this.loadout.trail, { keyPrefix: 'mission', reducedMotion: this.reduced });
    this.surface.dataset.chronoSource = 'none'; this.surface.dataset.chronoReplay = 'false';
    this.surface.dataset.screenShakeEnabled = String(this.screenShake && !this.reduced);
    this.rescuer = this.add.image(360, 920, 'drone').setDepth(4).setVisible(false).setTint(0xffe6a6);
    for (let i = 0; i < 11; i++) this.enemies.push({ id: '', image: this.add.image(0, 0, 'drone').setVisible(false).setDepth(2), active: false, velocity: 0, phase: 0, kind: 0, fireAt: 0, hp: 1, maxHp: 1 });
    this.projectileSprites = Array.from({ length: 96 }, () => this.add.image(0, 0, 'combat-projectile').setVisible(false).setDepth(2.5));
    this.pulseSprites = PULSE_IDS.includes(canonicalItemId('power', this.loadout.power ?? 'nova') as PulseId)
      ? Array.from({ length: 4 }, (_, i) => this.add.image(0, 0, 'combat-pulse-0').setVisible(false).setDepth(3.5 + i)) : [];
    this.keys = this.input.keyboard?.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT', true) as typeof this.keys;
    const releasePointer = (pointerId?: number) => {
      if (pointerId !== undefined && pointerId !== this.activePointerId) return;
      this.activePointerId = undefined; this.drag = undefined;
    };
    const releaseInput = () => { releasePointer(); this.command = undefined; this.dwell.reset(); Object.values(this.keys ?? {}).forEach(key => key.reset()); };
    this.surface.addEventListener('blur', releaseInput);
    const pointerCancel = () => releaseInput();
    this.surface.addEventListener('pointercancel', pointerCancel);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.surface.removeEventListener('blur', releaseInput); this.surface.removeEventListener('pointercancel', pointerCancel);
    });
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      const spellingBlocked = this.state.subject === 'spelling' && this.state.phase !== 'burst';
      if (spellingBlocked || this.state.paused || this.state.audioError || ['loading', 'rescue', 'landing', 'ended'].includes(this.state.phase)) {
        releasePointer(); return;
      }
      if (this.activePointerId !== undefined && pointer.id !== this.activePointerId) return;
      this.activePointerId = pointer.id;
      this.drag = { x: pointer.x, y: pointer.y };
      if (this.mission.inputEnabled) {
        this.captureArmed = true; this.inputMode = pointer.wasTouch ? 'touch' : 'keyboard';
      }
    });
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (this.activePointerId !== pointer.id) return;
      if (!pointer.isDown) { releasePointer(pointer.id); return; }
      const spellingBlocked = this.state.subject === 'spelling' && this.state.phase !== 'burst';
      if (this.state.paused || this.state.audioError || spellingBlocked || ['loading', 'rescue', 'landing', 'ended'].includes(this.state.phase)) {
        releasePointer(pointer.id); return;
      }
      const next = { x: pointer.x, y: pointer.y };
      // Keep the anchor current while gated so movement made during saving or
      // feedback is never replayed as a catch-up jump when combat resumes.
      if (!this.mission.inputEnabled) { this.drag = next; return; }
      if (!this.drag) { this.drag = next; return; }
      if (next.x === this.drag.x && next.y === this.drag.y) return;
      this.command = undefined;
      const moved = relativeDrag(this.ship, this.drag, next, MISSION_BOUNDS);
      this.ship.setPosition(moved.x, moved.y); this.drag = next; this.captureArmed = true;
      this.inputMode = pointer.wasTouch ? 'touch' : 'keyboard';
    });
    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => releasePointer(pointer.id));
    this.input.on('pointerupoutside', (pointer: Phaser.Input.Pointer) => releasePointer(pointer.id));
    const unsubscribe = this.mission.subscribe(state => {
      const damage = consumeCombatDamage(state.combatDamageCount, this.seenCombatDamage);
      this.seenCombatDamage = damage.previous;
      if (damage.changed) {
        this.damageFlashUntil = this.visualTime + .48;
        this.explode(this.ship.x, this.ship.y, 0xf2c16d, 8);
        this.audio.effect('hit');
        this.ship.y = Math.min(1170, this.ship.y + 30);
        if (shouldShakeForCombatDamage(state.phase, this.screenShake, this.reduced)) this.cameras.main.shake(130, .0018);
      }
      if (state.paused || state.phase !== 'burst') this.cameras.main.resetFX();
      if (state.phase === 'rescue' && this.state.phase !== 'rescue') { this.ship.setPosition(360, 1100); this.enemies.forEach(enemy => { if (enemy.kind !== 3) { enemy.active = false; enemy.image.setVisible(false); } }); }
      const spellingBlocked = state.subject === 'spelling' && state.phase !== 'burst';
      if (state.paused || state.audioError || spellingBlocked || ['loading', 'rescue', 'landing', 'ended'].includes(state.phase)) releasePointer();
      this.state = state;
      // Input can be temporarily gated while an answer is saved or feedback is
      // shown. Keep held keys tracked so continuous steering resumes when the
      // next phase accepts input; blur explicitly clears them above.
      if (!this.mission.inputEnabled || spellingBlocked) this.dwell.reset();
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsubscribe);
    this.surface.dataset.ready = 'true';
    this.surface.dataset.loadout = JSON.stringify(this.loadout);
    this.onReady();
  }

  commandCapture(id: string): void {
    // React can display a choice before Phaser's next layout frame. Keep that
    // command for this question instead of discarding a quick first click.
    if (this.precision && this.mission.inputEnabled && this.state.options.some(option => option.id === id)) {
      this.captureArmed = true; this.command = id; this.inputMode = 'precision';
      this.commandQuestion = `${this.state.promptId}:${this.state.attempt}:${this.state.options.length}`;
    }
  }

  podStyle(id: string): { left: number; top: number; maxWidth: number } | undefined {
    const index = this.state.options.findIndex(option => option.id === id);
    if (index < 0 || !this.game.canvas) return;
    const rect = this.game.canvas.getBoundingClientRect(), frame = this.surface.parentElement!.getBoundingClientRect();
    const column = this.state.options.length === 1 || (this.state.options.length !== 4
      && this.state.options.some(option => this.measurement.measureText(option.displayText).width > rect.width * .42 - 28));
    const currentQuestion = `${this.state.promptId}:${this.state.attempt}:${this.state.options.length}` === this.questionKey;
    const placed = currentQuestion ? this.pods.find(pod => pod.id === id) : undefined;
    const mathVisuals = this.state.subject === 'math' && this.state.mathVisuals;
    const position = placed ?? podLayout(this.state.options.length, column, mathVisuals)[index];
    const y = position.y;
    return { left: rect.left - frame.left + position.x / 720 * rect.width,
      top: rect.top - frame.top + y / 1280 * rect.height,
      maxWidth: this.podMaxWidths(rect, frame, column, mathVisuals)[index] };
  }

  private podMaxWidths(rect: DOMRect, frame: DOMRect, column: boolean, mathVisuals: boolean): number[] {
    const options = this.state.options;
    if (options.length === 4) return fourChoiceMaxWidths(options.map(option => this.measurement.measureText(option.displayText).width), rect, frame, mathVisuals);
    return options.map(() => rect.width * (column ? .85 : .42) - 8);
  }

  private explode(x: number, y: number, color = 0x7ce8dc, count = 22): void {
    let created = 0;
    for (const particle of this.particles) {
      if (particle.life > 0) continue;
      const angle = this.random() * Math.PI * 2, speed = 90 + this.random() * 260;
      Object.assign(particle, { x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: .35 + this.random() * .45, color });
      if (++created >= (this.reduced ? Math.min(6, count) : count)) break;
    }
  }

  private spawnWave(replenish = false): void {
    let spawned = 0;
    const weapon = canonicalItemId('weapon', this.loadout.weapon);
    const difficulty = weaponCombatDifficulty(weapon as WeaponId), count = difficulty.enemyCount;
    for (let i = 0; i < count; i++) {
      const enemy = this.enemies[i], kind = i % 3;
      if (replenish && enemy.active) continue;
      spawned++;
      enemy.id = crypto.randomUUID();
      enemy.active = true; enemy.velocity = difficulty.enemySpeed + i * 4; enemy.hp = enemy.maxHp = difficulty.enemyHealth;
      enemy.phase = i; enemy.kind = kind; enemy.fireAt = this.visualTime + 1.1 + (i % 3) * .45;
      const position = formationPoint(this.loadout.map, i, count);
      enemy.image.setTexture(kind === 1 ? 'drone-weaver' : kind === 2 ? 'drone-dart' : 'drone')
        .setPosition(position.x, position.y).setVisible(true);
    }
    this.surface.dataset.enemySpawnMaxY = String(Math.max(...this.enemies.filter(enemy => enemy.active).map(enemy => enemy.image.y)));
    if (spawned) this.audio.effect('burst');
  }

  private spawnBoss(): void {
    this.bossSpawned = true;
    const boss = this.enemies[10], difficulty = weaponCombatDifficulty(canonicalItemId('weapon', this.loadout.weapon) as WeaponId);
    Object.assign(boss, { id: `${this.mission.session.id}:boss`, active: true, kind: 3, phase: 0,
      hp: finalBattleTiming.bossHealth + difficulty.tier * 4, maxHp: finalBattleTiming.bossHealth + difficulty.tier * 4,
      velocity: 110, fireAt: this.visualTime + 3 });
    boss.image.setTexture('boss').setPosition(360, -150).setVisible(true);
    this.mission.setBossHealth(boss.maxHp);
  }

  update(_time: number, delta: number): void {
    if (!this.ship) return;
    this.mission.tick();
    const state = this.state, input = this.mission.inputEnabled;
    const dt = Math.min(50, delta) / 1000;
    const frozen = state.paused || Boolean(state.audioError) || ['loading', 'saving', 'assist', 'rescue', 'landing', 'ended'].includes(state.phase);
    const worldDt = frozen ? 0 : dt * (state.effect === 'slow' ? .45 : 1);
    this.visualTime += worldDt;
    if (!state.paused && !state.audioError && !['loading', 'landing', 'ended'].includes(state.phase)) this.cosmeticTime += dt;
    this.audio.setQuiet(state.phase !== 'burst' || state.paused || state.speaking);
    if (!state.paused && !state.audioError) this.audio.music();

    const key = `${state.promptId}:${state.attempt}:${state.options.length}`;
    const rect = this.game.canvas.getBoundingClientRect();
    const frame = this.surface.parentElement!.getBoundingClientRect();
    const column = state.options.length === 1 || (state.options.length !== 4
      && state.options.some(word => this.measurement.measureText(word.displayText).width > rect.width * .42 - 28));
    const tooWide = state.options.length !== 4
      && state.options.some(word => this.measurement.measureText(word.displayText).width > rect.width * .85 - 28);
    const positions = podLayout(state.options.length, column, state.subject === 'math' && state.mathVisuals);
    const needsFlightLayout = state.subject !== 'spelling' || state.phase === 'burst';
    const layoutMessage = needsFlightLayout && (rect.height < 430 || tooWide) ? 'Turn your device upright or make this window taller. Your mission will wait.' : '';
    if (layoutMessage !== this.layoutMessage) {
      this.layoutMessage = layoutMessage; this.mission.pause('layout', Boolean(layoutMessage)); this.onLayout(layoutMessage);
    }
    if (key !== this.questionKey) {
      this.questionKey = key; this.dwell.reset();
      if (this.commandQuestion !== key) this.command = undefined;
      this.captureArmed = Boolean(this.command);
      this.pods = state.options.map((word, index) => ({ id: word.id, ...positions[index] }));
      this.enemies.forEach(enemy => { enemy.active = false; enemy.image.setVisible(false); });
    }
    if (this.previousPhase !== state.phase) {
      if (state.phase !== 'burst') { this.combat.clear(); this.projectileSprites.forEach(sprite => sprite.setVisible(false)); this.pulseSprites.forEach(sprite => sprite.setVisible(false)); }
      if (state.phase === 'feedback') { this.explode(this.ship.x, this.ship.y - 40, 0xf9cd73, 30); this.audio.effect('star'); }
      if (state.phase === 'burst') {
        this.burstAt = this.cosmeticTime; this.gateHit = false; this.gateTravel = 0;
        if (!state.finalBattle || state.finalBattle.stage === 'waves') this.spawnWave();
      }
      this.previousPhase = state.phase;
    }
    if (state.phase === 'burst' && state.finalBattle && !frozen) {
      if (state.finalBattle.stage === 'waves' && state.finalBattle.elapsedMs >= this.nextWaveAt) {
        this.spawnWave(true); this.nextWaveAt = state.finalBattle.elapsedMs + finalBattleTiming.waveIntervalMs;
      }
      if (state.finalBattle.stage === 'boss' && !this.bossSpawned) this.spawnBoss();
      if (state.finalBattle.stage === 'collect' || state.finalBattle.stage === 'complete') {
        for (const enemy of this.enemies) { enemy.active = false; enemy.image.setVisible(false); }
        for (const shot of this.enemyShots) shot.active = false;
      }
    }
    if (state.nova !== this.nova) {
      this.nova = state.nova; this.novaAt = this.cosmeticTime;
      const pulse = canonicalItemId('power', this.loadout.power ?? 'nova') as PulseId;
      this.combat.activatePulse(pulse, this.ship.x, this.ship.y); this.audio.playCombat(pulse);
      if (pulse === 'pulse.chrono-echo') this.surface.dataset.chronoSource = this.combat.lastChronoSource ?? 'none';
      this.lastPulseEffect = state.effect ?? null;
      this.audio.effect('burst');
    }
    if (state.effect !== this.lastPulseEffect) {
      this.lastPulseEffect = state.effect ?? null;
      if (state.effect?.startsWith('pulse.')) { this.combat.activatePulse(state.effect as PulseId, this.ship.x, this.ship.y,
        canonicalItemId('power', this.loadout.power ?? 'nova') as PulseId); this.audio.playCombat(state.effect);
        if (state.effect === 'pulse.chrono-echo') this.surface.dataset.chronoSource = this.combat.lastChronoSource ?? 'none'; }
    }

    if (input && (state.subject !== 'spelling' || state.phase === 'burst')) {
      const destination = this.pods.find(pod => pod.id === this.command);
      if (destination) {
        const dx = destination.x - this.ship.x, dy = destination.y - this.ship.y;
        if (Math.hypot(dx, dy) < 16) { const point = clampShip(destination, MISSION_BOUNDS); this.ship.setPosition(point.x, point.y); }
        else { const point = steer(this.ship, { x: dx, y: dy }, dt, MISSION_BOUNDS); this.ship.setPosition(point.x, point.y); }
      } else if (document.activeElement === this.surface && this.keys) {
        const down = (a: string, b: string) => Number(this.keys![a].isDown || this.keys![b].isDown);
        const direction = { x: down('D', 'RIGHT') - down('A', 'LEFT'), y: down('S', 'DOWN') - down('W', 'UP') };
        if (direction.x || direction.y) { this.inputMode = 'keyboard'; this.captureArmed = true; }
        const point = steer(this.ship, direction, dt, MISSION_BOUNDS); this.ship.setPosition(point.x, point.y);
      }
    }

    let overlap: string | null = null;
    const labels = [...this.surface.parentElement!.querySelectorAll<HTMLElement>('[data-pod-id]')];
    const maxWidths = this.podMaxWidths(rect, frame, column, state.subject === 'math' && Boolean(state.mathVisuals));
    const accepting = input && this.captureArmed && ['choice', 'assist'].includes(state.phase);
    for (let i = 0; i < this.pods.length; i++) {
      const pod = this.pods[i];
      pod.x = positions[i].x;
      pod.targetY = positions[i].targetY;
      if (state.phase === 'assist') pod.y = pod.targetY;
      else if (state.phase === 'choice') pod.y = Math.min(pod.targetY, pod.y + worldDt * (state.supportOffered ? 65 : 110));
      const label = labels.find(label => label.dataset.podId === pod.id);
      if (label) {
        label.style.left = `${rect.left - frame.left + pod.x / 720 * rect.width}px`;
        label.style.top = `${rect.top - frame.top + pod.y / 1280 * rect.height}px`;
        label.style.width = 'max-content';
        label.style.maxWidth = `${maxWidths[i]}px`;
        const box = label.getBoundingClientRect();
        // Capture follows the visible container, including wrapped labels. Labels never overlap.
        if (accepting && (!this.command || this.command === pod.id)
          && Math.abs(this.ship.x - pod.x) < box.width / rect.width * 360
          && Math.abs(this.ship.y - pod.y) < box.height / rect.height * 640) overlap = pod.id;
        label.style.setProperty('--dwell', `${overlap === pod.id ? this.dwell.progress * 100 : 0}%`);
        label.dataset.capturing = String(overlap === pod.id);
      }
    }
    const capture = this.dwell.update(accepting ? overlap : null, dt * 1000);
    if (capture) { this.command = undefined; void this.mission.capture(capture, this.inputMode); }

    const weaponId = canonicalItemId('weapon', this.loadout.weapon) as WeaponId;
    if (state.phase === 'burst' && !frozen) {
      const spawned = this.combat.fire(weaponId, this.ship, this.enemies.map((enemy, id) => ({ id, x: enemy.image.x, y: enemy.image.y, active: enemy.active, radius: enemy.kind === 3 ? 62 : 0 })), worldDt, input && state.finalBattle?.stage !== 'collect');
      if (spawned.length && this.visualTime - this.shotAt > .12) { this.shotAt = this.visualTime; this.audio.playCombat(weaponId); }
    }

    this.world.clear(); this.effects.clear();
    this.mapLayers.forEach((layer, index) => { layer.tilePositionY = this.visualTime * parallaxRates(this.reduced)[index]; });
    drawScenery(this.world, this.loadout.map, this.visualTime, this.reduced, state.phase === 'burst');
    if (canonicalItemId('map', this.loadout.map) === 'map.starfield') for (const star of this.stars) {
      star.y = (star.y + star.speed * worldDt * (state.phase === 'burst' ? 2 : 1)) % 1280;
      this.world.fillStyle(star.speed > 150 ? 0x97b9d5 : 0x365575).fillRect(star.x, star.y, 2, this.reduced ? 4 : Math.round(star.speed / 12));
    }
    const combatTargets = this.enemies.map((enemy, id) => ({ id, x: enemy.image.x, y: enemy.image.y, active: enemy.active, radius: enemy.kind === 3 ? 62 : 0 }));
    const destroyed = state.phase === 'burst' && !frozen ? this.combat.step(worldDt, combatTargets) : [];
    const chrono = this.combat.pulses.find(pulse => pulse.id === 'pulse.chrono-echo');
    this.surface.dataset.chronoReplay = String(Boolean(chrono?.echoSpawned));
    // Some Pulses steer only combat targets. Copy those positions back to their
    // visuals, while the learning pods and answer state stay completely separate.
    for (const target of combatTargets) {
      const enemy = this.enemies[target.id];
      if (enemy?.active) enemy.image.setPosition(target.x, target.y);
    }
    for (const id of destroyed) { const enemy = this.enemies[id]; if (!enemy?.active) continue;
      enemy.hp--;
      if (enemy.kind === 3) this.mission.setBossHealth(enemy.hp);
      if (enemy.hp > 0) { this.explode(enemy.image.x, enemy.image.y, 0x9de8ff, this.reduced ? 3 : 8); continue; }
      enemy.active = false; enemy.image.setVisible(false);
      if (enemy.kind === 3) {
        for (let i = 0; i < 8; i++) this.scrap.drop(`${enemy.id}:salvage:${i}`, enemy.image.x + (i % 4 - 1.5) * 40, 460 + Math.floor(i / 4) * 45);
      } else this.scrap.drop(enemy.id, enemy.image.x, enemy.image.y);
      this.explode(enemy.image.x, enemy.image.y, 0xf4ad77, this.reduced ? 5 : 16); this.audio.effect('burst'); }
    const liveShots = this.combat.projectiles;
    this.projectileSprites.forEach((sprite, index) => { const projectile = liveShots[index]; if (!projectile) { sprite.setVisible(false); return; }
      sprite.setVisible(true).setAlpha(projectile.echo ? .5 : 1).setPosition(projectile.x, projectile.y).setRotation(Math.atan2(projectile.vy, projectile.vx) + Math.PI / 2)
        .setScale(projectile.weapon === 'weapon.comet-lance' || projectile.weapon === 'weapon.prism-lance' ? .9 : .62);
    });
    if (this.combat.beams.length) for (const beam of this.combat.beams) this.effects.fillStyle(0xf66ee7, this.reduced ? .55 : .83).fillRect(beam.x - 13, 0, 26, beam.y);
    this.pulseSprites.forEach((sprite, index) => { const pulse = this.combat.pulses[index]; if (!pulse) { sprite.setVisible(false); return; }
      const frame = pulseFrameIndex(pulse.age, pulse.duration);
      const key = `combat-pulse-${frame}`;
      const pulseX = pulse.id === 'pulse.twin-guardian' ? pulse.x + (pulse.side ?? 0) * 52 : pulse.x;
      const pulseY = pulse.id === 'pulse.twin-guardian' ? pulse.y - 24 : pulse.y;
      if (this.textures.exists(key)) sprite.setTexture(key).setPosition(pulseX, pulseY).setVisible(true).setAlpha((this.reduced ? .62 : .88) * (pulse.id === 'pulse.chrono-echo' ? .5 : 1))
        .setScale(.7 + pulse.age / pulse.duration * (this.reduced ? .5 : 1.8));
      const progress = Math.max(0, Math.min(1, (pulse.age - pulse.delay) / pulse.duration));
      const radius = Math.min(900, 90 + progress * 850), thickness = (this.reduced ? 3 : 8) * (pulse.id === 'pulse.chrono-echo' ? .65 : 1);
      this.effects.lineStyle(thickness, pulse.id === 'pulse.frost-time' ? 0x8ee6ff : pulse.id === 'pulse.gravity-well' ? 0xb191ff : pulse.id === 'pulse.prism-blossom' ? 0xffa9e5 : 0xffd16d, (this.reduced ? .4 : .68) * (pulse.id === 'pulse.chrono-echo' ? .5 : 1));
      if (pulse.id === 'pulse.chrono-echo' && pulse.echoVolley?.beam && pulse.echoSpawned) this.effects.fillStyle(0xf66ee7, (this.reduced ? .55 : .83) * .5).fillRect(pulse.x - 13, 0, 26, pulse.y - 38);
      if (pulse.id === 'pulse.chain-thunder') for (const link of pulse.links ?? []) this.effects.lineBetween(link.x, link.y, link.toX, link.toY);
      else if (pulse.id === 'pulse.solar-wall') this.effects.strokeRect(pulse.x - 310, pulse.y - progress * 960 - 46, 620, 92);
      else if (pulse.id === 'pulse.prism-blossom') for (let ray = 0; ray < 12; ray++) {
        const angle = ray * Math.PI / 6;
        this.effects.lineBetween(pulse.x, pulse.y, pulse.x + Math.cos(angle) * radius, pulse.y + Math.sin(angle) * radius);
      }
      else if (pulse.id === 'pulse.gravity-well') {
        const angle = this.visualTime * 5, orbit = 42 + progress * 115;
        this.effects.strokeCircle(pulse.x + Math.cos(angle) * orbit, pulse.y + Math.sin(angle) * orbit, Math.max(16, orbit * .42));
        this.effects.strokeCircle(pulse.x + Math.cos(angle + 2.1) * orbit, pulse.y + Math.sin(angle + 2.1) * orbit, Math.max(12, orbit * .31));
      }
      else if (pulse.id === 'pulse.twin-guardian') this.effects.strokeCircle(pulseX, pulseY, 25);
      else if (pulse.id === 'pulse.comet-rain') this.effects.strokeRect(pulse.x - 22, pulse.y - 32, 44, 64);
      else if (pulse.id === 'pulse.frost-time') this.effects.strokeCircle(pulse.x, pulse.y, 160 + progress * 120);
      else if (pulse.id === 'pulse.chrono-echo' && pulse.echoVolley) { /* The copied weapon volley itself is the echo shape. */ }
      else if (pulse.id === 'pulse.chrono-echo' && pulse.echoOf === 'pulse.prism-blossom') {
        const echoRadius = Math.min(800, Math.max(0, progress - .42) * 1500);
        for (let ray = 0; ray < 12; ray++) { const angle = ray * Math.PI / 6; this.effects.lineBetween(pulse.x, pulse.y, pulse.x + Math.cos(angle) * echoRadius, pulse.y + Math.sin(angle) * echoRadius); }
      }
      else if (pulse.id === 'pulse.chrono-echo' && pulse.echoOf === 'pulse.solar-wall') this.effects.strokeRect(pulse.x - 310, pulse.y - Math.max(0, progress - .42) * 1500 - 46, 620, 92);
      else if (pulse.id === 'pulse.chrono-echo') this.effects.strokeCircle(pulse.x, pulse.y, Math.min(800, Math.max(0, progress - .42) * 1500));
      else this.effects.strokeCircle(pulse.x, pulse.y, radius);
    });
    if (state.phase === 'burst') {
      for (const item of this.scrap.update(frozen ? 0 : worldDt, this.ship, state.effect === 'magnet' || state.finalBattle?.stage === 'collect')) this.onSalvage(item);
      drawSalvage(this.effects, this.scrap.items, this.reduced);
    }
    for (const projectile of this.enemyShots) {
      if (!projectile.active) continue;
      if (state.phase !== 'burst') { projectile.active = false; continue; }
      projectile.x += projectile.vx * worldDt; projectile.y += projectile.vy * worldDt;
      this.effects.fillStyle(0xff8d72).fillCircle(projectile.x, projectile.y, 9);
      this.effects.lineStyle(3, 0xffc0a3, .7).lineBetween(projectile.x, projectile.y + 15, projectile.x - projectile.vx * .035, projectile.y - projectile.vy * .035);
      if (projectile.y > 1320 || projectile.x < -30 || projectile.x > 750) projectile.active = false;
      else if (input && state.phase === 'burst' && Phaser.Math.Distance.Between(projectile.x, projectile.y, this.ship.x, this.ship.y) < 30) {
        projectile.active = false; this.mission.combatHit(); this.explode(projectile.x, projectile.y, 0xff8d72, 7);
      }
    }
    if (state.phase === 'burst' && canonicalItemId('map', this.loadout.map) === 'map.magma-station') {
      const age = this.cosmeticTime - this.burstAt, opening = 360 + Math.sin(this.visualTime * 1.5) * 150;
      if (age < 1) { this.effects.lineStyle(4, 0xf5c67b, .7).strokeRect(0, 640, opening - 110, 16).strokeRect(opening + 110, 640, 720 - opening - 110, 16); }
      else {
        this.gateTravel += worldDt * 260;
        const y = 640 + this.gateTravel;
        this.world.fillStyle(0xa65a3d).fillRect(0, y, opening - 110, 22).fillRect(opening + 110, y, 720 - opening - 110, 22);
        if (input && !this.gateHit && Math.abs(this.ship.y - y) < 35 && Math.abs(this.ship.x - opening) > 85) { this.gateHit = true; this.mission.combatHit(); }
      }
    }
    const frozenEnemies = this.combat.pulses.some(pulse => pulse.id === 'pulse.frost-time' && pulse.age < .72);
    for (const enemy of this.enemies) {
      if (!enemy.active) continue;
      if (state.phase !== 'burst' && state.phase !== 'rescue') { enemy.active = false; enemy.image.setVisible(false); continue; }
      const enemyDt = frozenEnemies ? 0 : worldDt;
      if (enemy.kind === 3) {
        enemy.image.y = Math.min(260, enemy.image.y + enemy.velocity * enemyDt);
        if (enemyDt) enemy.image.x = 360 + Math.sin(this.visualTime * .55) * 170;
      } else enemy.image.y += enemy.velocity * enemyDt;
      if (enemy.kind === 1) enemy.image.x += Math.sin(this.visualTime * 2 + enemy.phase) * enemyDt * 145;
      if (enemy.kind === 2) enemy.image.x += Math.cos(this.visualTime * 3 + enemy.phase) * enemyDt * 80;
      if (state.phase === 'burst' && enemy.fireAt <= this.visualTime && enemy.image.y > 30 && enemy.image.y < 770) {
        enemy.fireAt = this.visualTime + 1.8 + (enemy.phase % 3) * .35;
        const projectile = this.enemyShots.find(shot => !shot.active);
        if (projectile) { const dx = this.ship.x - enemy.image.x, dy = this.ship.y - enemy.image.y, distance = Math.max(1, Math.hypot(dx, dy));
          Object.assign(projectile, { x: enemy.image.x, y: enemy.image.y + 15, vx: dx / distance * 260, vy: dy / distance * 260, active: true }); }
      }
      if (state.phase === 'burst' && enemy.fireAt - this.visualTime < .45 && enemy.image.y > 30 && enemy.image.y < 770) {
        this.effects.lineStyle(2, 0xffb478, .55).lineBetween(enemy.image.x, enemy.image.y + 18, this.ship.x, this.ship.y - 28);
        enemy.image.setAlpha(.62 + Math.abs(Math.sin(this.cosmeticTime * 18)) * .38);
      } else enemy.image.setAlpha(1);
      if (enemy.image.y > 1350) { enemy.active = false; enemy.image.setVisible(false); }
      if (enemy.hp < enemy.maxHp) this.effects.fillStyle(0x271f38,.8).fillRect(enemy.image.x - 22, enemy.image.y - 29, 44, 4)
        .fillStyle(0x7effcb,.9).fillRect(enemy.image.x - 22, enemy.image.y - 29, 44 * enemy.hp / enemy.maxHp, 4);
      if (input && state.phase === 'burst' && Phaser.Math.Distance.Between(enemy.image.x, enemy.image.y, this.ship.x, this.ship.y) < 55) {
        this.mission.combatHit(); this.explode(enemy.image.x, enemy.image.y, 0xc8b3ef);
        if (enemy.kind !== 3) { enemy.active = false; enemy.image.setVisible(false); }
      }
    }
    for (const particle of this.particles) {
      if (particle.life <= 0) continue;
      particle.life -= worldDt; particle.x += particle.vx * worldDt; particle.y += particle.vy * worldDt;
      this.effects.fillStyle(particle.color, Math.min(1, particle.life * 2)).fillRect(particle.x, particle.y, 6, 6);
    }
    this.trailEmitter?.update(dt, this.reduced);
    this.effects.lineStyle(2, state.phase === 'rescue' ? 0xfacb70 : 0x70e0d2, .3).strokeCircle(this.ship.x, this.ship.y, state.phase === 'rescue' ? 76 : 58);
    if (this.visualTime < this.damageFlashUntil) {
      const progress = (this.damageFlashUntil - this.visualTime) / .48;
      this.effects.lineStyle(this.reduced ? 3 : 5, 0xffaa76, .88 * progress).strokeCircle(this.ship.x, this.ship.y, 70 + (1 - progress) * 16);
      this.effects.lineStyle(2, 0xffe2a8, .72 * progress).strokeCircle(this.ship.x, this.ship.y, 54);
    }
    this.surface.dataset.damageFeedbackActive = String(this.visualTime < this.damageFlashUntil);
    this.surface.dataset.cameraShaking = String(this.cameras.main.shakeEffect.isRunning);
    if (state.effect) this.effects.lineStyle(this.reduced ? 2 : 5, state.effect === 'shield' ? 0x9bd8ff : state.effect === 'slow' ? 0xdac0ff : 0xf9cd73, .7).strokeCircle(this.ship.x, this.ship.y, 75);
    this.rescuer.setVisible(state.phase === 'rescue').setPosition(this.ship.x + Math.sin(this.cosmeticTime * 4) * 20, this.ship.y - 125);
    const novaAge = this.cosmeticTime - this.novaAt;
    if (novaAge < .7) this.effects.lineStyle(this.reduced ? 3 : 10, 0xdac0ff, .7 - novaAge).strokeCircle(this.ship.x, this.ship.y, 80 + novaAge * (this.reduced ? 150 : 1100));
    if (this.reportAt + 100 < performance.now()) {
      this.reportAt = performance.now();
      this.surface.dataset.shipX = String(Math.round(this.ship.x)); this.surface.dataset.shipY = String(Math.round(this.ship.y));
      this.surface.dataset.activeMs = String(Math.round(state.activeMs)); this.surface.dataset.phase = state.phase;
      this.surface.dataset.activeShots = String(this.combat.activeCount);
      this.surface.dataset.finalBattle = state.finalBattle?.stage ?? 'none';
      this.surface.dataset.bossX = String(Math.round(this.enemies[10].image.x));
      this.surface.dataset.bossY = String(Math.round(this.enemies[10].image.y));
      this.surface.dataset.bossHealth = String(this.enemies[10].hp);
      this.surface.dataset.salvagePickups = JSON.stringify(this.scrap.items.map(item => ({ x: Math.round(item.x), y: Math.round(item.y) })));
      this.surface.dataset.powerEffect = state.effect ?? 'none';
      this.surface.dataset.gate = state.phase === 'burst' && canonicalItemId('map', this.loadout.map) === 'map.magma-station' ? this.cosmeticTime - this.burstAt < 1 ? 'warning' : 'moving' : 'none';
    }
  }
}
