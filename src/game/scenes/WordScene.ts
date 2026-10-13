import Phaser from 'phaser';
import { podLayout } from '../podLayout';
import { WordMission, CaptureDwell, type MissionSnapshot } from '../../learning/mission';
import { seededRandom } from '../../learning/words';
import { clampShip, MISSION_BOUNDS, relativeDrag, steer, type Point } from '../../platform/flight';
import type { InputMode } from '../../learning/records';
import type { WordAudio } from '../../audio/words';
import { shipArt, type Loadout } from '../../learning/progression';
import { drawScenery } from '../scenery';

type Pod = { id: string; x: number; y: number; targetY: number };
type Enemy = { image: Phaser.GameObjects.Image; active: boolean; velocity: number; phase: number; kind: number; fireAt: number };
type Shot = { x: number; y: number; active: boolean };
type EnemyShot = { x: number; y: number; vx: number; vy: number; active: boolean };
type Particle = { x: number; y: number; vx: number; vy: number; life: number; color: number };

export class WordScene extends Phaser.Scene {
  private ship!: Phaser.GameObjects.Image;
  private world!: Phaser.GameObjects.Graphics;
  private effects!: Phaser.GameObjects.Graphics;
  private keys?: Record<string, Phaser.Input.Keyboard.Key>;
  private drag?: Point;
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
  private burstAt = 0;
  private gateHit = false;
  private gateTravel = 0;
  private readonly scrap = Array.from({ length: 24 }, () => ({ x: 0, y: 0, active: false }));
  private rescuer!: Phaser.GameObjects.Image;
  private reportAt = 0;
  private readonly random: () => number;
  private readonly enemies: Enemy[] = [];
  private readonly enemyShots: EnemyShot[] = Array.from({ length: 18 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, active: false }));
  private readonly shots: Shot[] = Array.from({ length: 36 }, () => ({ x: 0, y: 0, active: false }));
  private readonly particles: Particle[] = Array.from({ length: 128 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, life: 0, color: 0 }));
  private readonly stars = Array.from({ length: 100 }, (_, i) => ({ x: (i * 173 + 41) % 720, y: (i * 227 + 93) % 1280, speed: 90 + (i % 4) * 45 }));
  private readonly measurement = document.createElement('canvas').getContext('2d')!;

  constructor(private readonly surface: HTMLElement, private readonly mission: WordMission,
    private readonly audio: WordAudio, private readonly precision: boolean, private readonly reduced: boolean,
    private readonly onReady: () => void, private readonly onError: () => void, private readonly onLayout: (message: string) => void,
    private readonly loadout: Loadout) {
    super('word-mission'); this.state = mission.snapshot(); this.random = seededRandom(mission.session.seed ^ 0xA521);
    this.measurement.font = '600 24px "Segoe UI", sans-serif';
  }

  preload(): void {
    this.load.on('loaderror', this.onError);
    this.load.svg('scout', shipArt(this.loadout), { width: 96, height: 87 });
    this.load.svg('drone', '/assets/art/drone.svg', { width: 72, height: 52 });
    this.load.svg('drone-weaver', '/assets/art/drone-weaver.svg', { width: 72, height: 52 });
    this.load.svg('drone-dart', '/assets/art/drone-dart.svg', { width: 72, height: 52 });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(this.loadout.map === 'ice' ? '#0b1c32' : this.loadout.map === 'magma' ? '#251725' : '#071228');
    this.world = this.add.graphics();
    this.effects = this.add.graphics();
    this.ship = this.add.image(360, 1080, 'scout').setDepth(3);
    this.rescuer = this.add.image(360, 920, 'drone').setDepth(4).setVisible(false).setTint(0xffe6a6);
    for (let i = 0; i < 10; i++) this.enemies.push({ image: this.add.image(0, 0, 'drone').setVisible(false).setDepth(2), active: false, velocity: 0, phase: 0, kind: 0, fireAt: 0 });
    this.keys = this.input.keyboard?.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT', true) as typeof this.keys;
    const releaseInput = () => { this.drag = undefined; this.command = undefined; this.dwell.reset(); Object.values(this.keys ?? {}).forEach(key => key.reset()); };
    this.surface.addEventListener('blur', releaseInput);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.surface.removeEventListener('blur', releaseInput));
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.mission.inputEnabled && (this.state.subject !== 'spelling' || this.state.phase === 'burst')) { this.captureArmed = true; this.drag = { x: pointer.x, y: pointer.y }; this.inputMode = pointer.wasTouch ? 'touch' : 'keyboard'; }
    });
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (!this.drag || !pointer.isDown || !this.mission.inputEnabled) return;
      this.command = undefined;
      const next = { x: pointer.x, y: pointer.y }, moved = relativeDrag(this.ship, this.drag, next, MISSION_BOUNDS);
      this.ship.setPosition(moved.x, moved.y); this.drag = next;
    });
    this.input.on('pointerup', () => { this.drag = undefined; });
    const unsubscribe = this.mission.subscribe(state => {
      if (state.shields < this.state.shields) { this.explode(this.ship.x, this.ship.y, 0xf2c16d, 8); this.audio.effect('hit'); this.ship.y = Math.min(1170, this.ship.y + 30); }
      if (state.phase === 'rescue' && this.state.phase !== 'rescue') { this.ship.setPosition(360, 1100); this.enemies.forEach(enemy => { enemy.active = false; enemy.image.setVisible(false); }); }
      this.state = state;
      // Input can be temporarily gated while an answer is saved or feedback is
      // shown. Keep held keys tracked so continuous steering resumes when the
      // next phase accepts input; blur explicitly clears them above.
      if (!this.mission.inputEnabled || state.subject === 'spelling' && state.phase !== 'burst') { this.drag = undefined; this.dwell.reset(); }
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
      maxWidth: rect.width * (this.state.options.length === 4 ? .25 : column ? .85 : .42) - 8 };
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

  private spawnWave(): void {
    const count = this.loadout.weapon === 'prism' ? 10 : this.loadout.weapon === 'twin' ? 8 : 7;
    for (let i = 0; i < count; i++) {
      const enemy = this.enemies[i], kind = i % 3;
      enemy.active = true; enemy.velocity = 150 + i * 12; enemy.phase = i; enemy.kind = kind; enemy.fireAt = this.visualTime + 1.1 + (i % 3) * .45;
      enemy.image.setTexture(kind === 1 ? 'drone-weaver' : kind === 2 ? 'drone-dart' : 'drone')
        .setPosition(90 + (i % 4) * 180, -100 - Math.floor(i / 4) * 150).setVisible(true);
    }
    this.surface.dataset.enemySpawnMaxY = String(Math.max(...this.enemies.filter(enemy => enemy.active).map(enemy => enemy.image.y)));
    this.audio.effect('burst');
  }

  update(_time: number, delta: number): void {
    if (!this.ship) return;
    this.mission.tick();
    const state = this.state, input = this.mission.inputEnabled;
    const dt = Math.min(50, delta) / 1000;
    const frozen = state.paused || Boolean(state.audioError) || ['loading', 'saving', 'assist', 'landing', 'ended'].includes(state.phase);
    const worldDt = frozen ? 0 : dt * (state.effect === 'slow' ? .45 : 1);
    this.visualTime += worldDt;
    if (!state.paused && !state.audioError && !['loading', 'landing', 'ended'].includes(state.phase)) this.cosmeticTime += dt;
    this.audio.setQuiet(state.phase !== 'burst' || state.speaking);
    if (!state.paused && !state.audioError) this.audio.music();

    const key = `${state.promptId}:${state.attempt}:${state.options.length}`;
    const rect = this.game.canvas.getBoundingClientRect();
    const frame = this.surface.parentElement!.getBoundingClientRect();
    const column = state.options.length === 1 || (state.options.length !== 4
      && state.options.some(word => this.measurement.measureText(word.displayText).width > rect.width * .42 - 28));
    const tooWide = state.options.length !== 4
      && state.options.some(word => this.measurement.measureText(word.displayText).width > rect.width * .85 - 28);
    const positions = podLayout(state.options.length, column, state.subject === 'math' && state.mathVisuals);
    const layoutMessage = rect.height < (state.subject === 'spelling' && state.phase !== 'burst' ? 180 : 430) || tooWide ? 'Turn your device upright or make this window taller. Your mission will wait.' : '';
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
      if (state.phase !== 'burst') this.shots.forEach(shot => { shot.active = false; });
      if (state.phase === 'feedback') { this.explode(this.ship.x, this.ship.y - 40, 0xf9cd73, 30); this.audio.effect('star'); }
      if (state.phase === 'burst') { this.burstAt = this.cosmeticTime; this.gateHit = false; this.gateTravel = 0; this.spawnWave(); }
      this.previousPhase = state.phase;
    }
    if (state.nova !== this.nova) {
      this.nova = state.nova; this.novaAt = this.cosmeticTime;
      this.enemies.forEach(enemy => { if (enemy.active) this.explode(enemy.image.x, enemy.image.y, 0xdac0ff, 16); enemy.active = false; enemy.image.setVisible(false); });
      this.audio.effect('burst');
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
        label.style.maxWidth = `${rect.width * (state.options.length === 4 ? .25 : column ? .85 : .42) - 8}px`;
        const box = label.getBoundingClientRect();
        // Capture follows the visible container, including wrapped labels. Adjacent lanes stay separate.
        if (accepting && (!this.command || this.command === pod.id)
          && Math.abs(this.ship.x - pod.x) < box.width / rect.width * 360
          && Math.abs(this.ship.y - pod.y) < box.height / rect.height * 640) overlap = pod.id;
        label.style.setProperty('--dwell', `${overlap === pod.id ? this.dwell.progress * 100 : 0}%`);
        label.dataset.capturing = String(overlap === pod.id);
      }
    }
    const capture = this.dwell.update(accepting ? overlap : null, dt * 1000);
    if (capture) { this.command = undefined; void this.mission.capture(capture, this.inputMode); }

    if (input && state.phase === 'burst' && this.visualTime - this.shotAt > (this.loadout.weapon === 'prism' ? .3 : .12)) {
      this.shotAt = this.visualTime;
      for (const offset of this.loadout.weapon === 'twin' ? [-22, 22] : [0]) {
        const shot = this.shots.find(shot => !shot.active);
        if (shot) Object.assign(shot, { active: true, x: this.ship.x + offset, y: this.ship.y - 44 });
      }
      this.audio.effect('shot');
    }

    this.world.clear(); this.effects.clear();
    drawScenery(this.world, this.loadout.map, this.visualTime, this.reduced);
    if (this.loadout.map === 'starfield') for (const star of this.stars) {
      star.y = (star.y + star.speed * worldDt * (state.phase === 'burst' ? 2 : 1)) % 1280;
      this.world.fillStyle(star.speed > 150 ? 0x97b9d5 : 0x365575).fillRect(star.x, star.y, 2, this.reduced ? 4 : Math.round(star.speed / 12));
    }
    for (const shot of this.shots) {
      if (!shot.active) continue;
      shot.y -= worldDt * 1050;
      if (shot.y < -30) shot.active = false;
      this.effects.fillStyle(this.loadout.weapon === 'prism' ? 0xdac0ff : 0xa6ffff).fillRect(shot.x - (this.loadout.weapon === 'prism' ? 14 : 3), shot.y, this.loadout.weapon === 'prism' ? 28 : 6, this.loadout.weapon === 'prism' ? 160 : 22);
      // Weapon collision is confined to the enemy pool. Answer pods are never weapon targets.
      if (state.phase === 'burst') for (const enemy of this.enemies) {
        if (enemy.active && Math.abs(enemy.image.x - shot.x) < (this.loadout.weapon === 'prism' ? 48 : 34) && enemy.image.y >= shot.y - 35 && enemy.image.y <= shot.y + (this.loadout.weapon === 'prism' ? 160 : 35)) {
          enemy.active = false; enemy.image.setVisible(false); shot.active = false;
          const pickup = this.scrap.find(item => !item.active); if (pickup) Object.assign(pickup, { x: enemy.image.x, y: enemy.image.y, active: true });
          this.explode(enemy.image.x, enemy.image.y, 0xf4ad77); this.audio.effect('burst'); break;
        }
      }
    }
    // Scrap is decorative; it has no learning credit, charge, or answer interaction.
    for (const item of this.scrap) {
      if (!item.active) continue;
      if (state.phase !== 'burst') { item.active = false; continue; }
      if (state.effect === 'magnet') { const dx = this.ship.x - item.x, dy = this.ship.y - item.y, distance = Math.max(1, Math.hypot(dx, dy)); item.x += dx / distance * worldDt * 420; item.y += dy / distance * worldDt * 420; }
      else item.y += worldDt * 90;
      this.effects.fillStyle(0xf9cd73).fillRect(item.x - 5, item.y - 5, 10, 10);
      if (Math.hypot(this.ship.x - item.x, this.ship.y - item.y) < 35 || item.y > 1330) item.active = false;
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
    if (state.phase === 'burst' && this.loadout.map === 'magma') {
      const age = this.cosmeticTime - this.burstAt, opening = 360 + Math.sin(this.visualTime * 1.5) * 150;
      if (age < 1) { this.effects.lineStyle(4, 0xf5c67b, .7).strokeRect(0, 640, opening - 110, 16).strokeRect(opening + 110, 640, 720 - opening - 110, 16); }
      else {
        this.gateTravel += worldDt * 260;
        const y = 640 + this.gateTravel;
        this.world.fillStyle(0xa65a3d).fillRect(0, y, opening - 110, 22).fillRect(opening + 110, y, 720 - opening - 110, 22);
        if (input && !this.gateHit && Math.abs(this.ship.y - y) < 35 && Math.abs(this.ship.x - opening) > 85) { this.gateHit = true; this.mission.combatHit(); }
      }
    }
    for (const enemy of this.enemies) {
      if (!enemy.active) continue;
      if (state.phase !== 'burst' && state.phase !== 'rescue') { enemy.active = false; enemy.image.setVisible(false); continue; }
      enemy.image.y += enemy.velocity * worldDt;
      if (enemy.kind === 1) enemy.image.x += Math.sin(this.visualTime * 2 + enemy.phase) * worldDt * 145;
      if (enemy.kind === 2) enemy.image.x += Math.cos(this.visualTime * 3 + enemy.phase) * worldDt * 80;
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
      if (input && state.phase === 'burst' && Phaser.Math.Distance.Between(enemy.image.x, enemy.image.y, this.ship.x, this.ship.y) < 55) {
        this.mission.combatHit(); this.explode(enemy.image.x, enemy.image.y, 0xc8b3ef);
        enemy.active = false; enemy.image.setVisible(false);
      }
    }
    for (const particle of this.particles) {
      if (particle.life <= 0) continue;
      particle.life -= worldDt; particle.x += particle.vx * worldDt; particle.y += particle.vy * worldDt;
      this.effects.fillStyle(particle.color, Math.min(1, particle.life * 2)).fillRect(particle.x, particle.y, 6, 6);
    }
    const flame = (this.loadout.trail === 'flare' ? 55 : 25) + (this.reduced ? 0 : Math.sin(this.cosmeticTime * 30) * 9);
    this.effects.fillStyle(0x3587a2, .6).fillRect(this.ship.x - 14, this.ship.y + 38, 28, flame + 12);
    this.effects.fillStyle(this.loadout.trail === 'gold' ? 0xf9cd73 : 0x7eeae0).fillRect(this.ship.x - 7, this.ship.y + 38, 14, flame);
    this.effects.lineStyle(2, state.phase === 'rescue' ? 0xfacb70 : 0x70e0d2, .3).strokeCircle(this.ship.x, this.ship.y, state.phase === 'rescue' ? 76 : 58);
    if (state.effect) this.effects.lineStyle(this.reduced ? 2 : 5, state.effect === 'shield' ? 0x9bd8ff : state.effect === 'slow' ? 0xdac0ff : 0xf9cd73, .7).strokeCircle(this.ship.x, this.ship.y, 75);
    this.rescuer.setVisible(state.phase === 'rescue').setPosition(this.ship.x + Math.sin(this.cosmeticTime * 4) * 20, this.ship.y - 125);
    const novaAge = this.cosmeticTime - this.novaAt;
    if (novaAge < .7) this.effects.lineStyle(this.reduced ? 3 : 10, 0xdac0ff, .7 - novaAge).strokeCircle(this.ship.x, this.ship.y, 80 + novaAge * (this.reduced ? 150 : 1100));
    if (this.reportAt + 100 < performance.now()) {
      this.reportAt = performance.now();
      this.surface.dataset.shipX = String(Math.round(this.ship.x)); this.surface.dataset.shipY = String(Math.round(this.ship.y));
      this.surface.dataset.activeMs = String(Math.round(state.activeMs)); this.surface.dataset.phase = state.phase;
      this.surface.dataset.activeShots = String(this.shots.filter(shot => shot.active).length);
      this.surface.dataset.powerEffect = state.effect ?? 'none';
      this.surface.dataset.gate = state.phase === 'burst' && this.loadout.map === 'magma' ? this.cosmeticTime - this.burstAt < 1 ? 'warning' : 'moving' : 'none';
    }
  }
}
