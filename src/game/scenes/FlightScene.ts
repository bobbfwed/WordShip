import Phaser from 'phaser';
import defaults from '../../../default-config.json';
import { ActiveClock, clampShip, relativeDrag, steer, type Point } from '../../platform/flight';
import { shipArt, type Loadout } from '../../learning/progression';
import { drawScenery } from '../scenery';
import { SalvageFlight } from '../salvageFlight';

export class FlightScene extends Phaser.Scene {
  private ship!: Phaser.GameObjects.Image;
  private effects!: Phaser.GameObjects.Graphics;
  private scenery!: Phaser.GameObjects.Graphics;
  private keys?: Record<string, Phaser.Input.Keyboard.Key>;
  private drag?: Point;
  private readonly clock = new ActiveClock(() => performance.now());
  private lastElapsed = 0;
  private reportAt = 0;
  private firing = false;
  private readonly salvage = new SalvageFlight();
  private readonly stars = Array.from({ length: 70 }, (_, i) => ({
    x: (i * 173 + 41) % defaults.display.logicalWidth,
    y: (i * 227 + 93) % defaults.display.logicalHeight,
    speed: 90 + (i % 4) * 45,
  }));

  constructor(private readonly surface: HTMLElement, private readonly onPause: () => void, private readonly loadout: Loadout,
    private readonly salvageMode = false, private readonly onSalvage: (id: string) => void = () => {}) {
    super(salvageMode ? 'salvage-run' : 'flight-check');
    this.clock.setPaused('focus', true);
  }

  preload(): void { this.load.svg('equipped-ship', shipArt(this.loadout), { width: 96, height: 87 }); }

  create(): void {
    this.cameras.main.setBackgroundColor(this.loadout.map === 'ice' ? '#0b1c32' : '#080f24');
    this.scenery = this.add.graphics();
    const guide = this.add.graphics();
    guide.lineStyle(1, 0x26426a, 0.5).strokeRoundedRect(28, 704, 664, 484, 24);

    this.effects = this.add.graphics();
    this.ship = this.add.image(360, 1030, 'equipped-ship');

    this.keys = this.input.keyboard?.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE', false) as typeof this.keys;
    this.input.keyboard?.on('keydown-ESC', () => { if (this.focused()) this.onPause(); });
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!this.clock.paused) this.drag = { x: pointer.x, y: pointer.y };
    });
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (!this.drag || !pointer.isDown || this.clock.paused) return;
      const next = { x: pointer.x, y: pointer.y };
      const moved = relativeDrag(this.ship, this.drag, next);
      this.ship.setPosition(moved.x, moved.y);
      this.drag = next;
    });
    this.input.on('pointerup', () => { this.drag = undefined; });
    this.surface.dataset.ready = 'true';
    this.surface.dataset.loadout = JSON.stringify(this.loadout);
    this.report();
  }

  private focused(): boolean { return document.activeElement === this.surface; }

  setPaused(reason: string, paused: boolean): void {
    this.clock.setPaused(reason, paused);
    this.lastElapsed = this.clock.tick();
    if (paused) {
      this.drag = undefined;
      this.firing = false;
      for (const key of Object.values(this.keys ?? {})) key.reset();
    }
    this.surface.dataset.paused = String(this.clock.paused);
    if (this.ship) this.report();
  }

  private report(): void {
    this.surface.dataset.shipX = String(Math.round(this.ship.x));
    this.surface.dataset.shipY = String(Math.round(this.ship.y));
    this.surface.dataset.activeMs = String(Math.round(this.lastElapsed));
    this.surface.dataset.paused = String(this.clock.paused);
  }

  update(): void {
    if (!this.ship) return;
    const elapsed = this.clock.tick();
    const seconds = Math.min(0.05, Math.max(0, elapsed - this.lastElapsed) / 1000);
    this.lastElapsed = elapsed;
    if (!this.clock.paused && this.focused() && this.keys) {
      const down = (first: string, second: string) => Number(this.keys![first].isDown || this.keys![second].isDown);
      const moved = steer(this.ship, {
        x: down('D', 'RIGHT') - down('A', 'LEFT'),
        y: down('S', 'DOWN') - down('W', 'UP'),
      }, seconds);
      this.ship.setPosition(moved.x, moved.y);
    }
    this.effects.clear();
    this.scenery.clear(); drawScenery(this.scenery, this.loadout.map, elapsed / 1000, true);
    if (this.loadout.map === 'starfield') for (const star of this.stars) {
      star.y = (star.y + star.speed * seconds) % defaults.display.logicalHeight;
      this.effects.fillStyle(star.speed > 60 ? 0xa6ccf4 : 0x43597c)
        .fillRect(star.x, star.y, 2, Math.round(star.speed / 12));
    }
    this.effects.fillStyle(this.loadout.trail === 'gold' ? 0xfacb70 : 0x75edda, 0.7).fillRect(this.ship.x - 7, this.ship.y + 38, 14, (this.loadout.trail === 'flare' ? 50 : 20) + Math.sin(elapsed / 90) * 6);
    if (!this.salvageMode) for (let i = 0; i < 6; i++) {
      const y = this.ship.y - 45 - ((elapsed * 0.5 + i * 170) % 1050);
      if (y > 0) for (const offset of this.loadout.weapon === 'twin' ? [-22, 22] : [0])
        this.effects.fillStyle(this.loadout.weapon === 'prism' ? 0xdac0ff : 0x8cebe0, 0.65).fillRect(this.ship.x + offset - 2, y, this.loadout.weapon === 'prism' ? 12 : 4, this.loadout.weapon === 'prism' ? 70 : 16);
    }
    if (this.salvageMode) {
      const active = !this.clock.paused && this.focused(), firing = defaults.gameplay.autoFire || this.firing || Boolean(this.keys?.SPACE.isDown);
      for (const id of this.salvage.update(active ? seconds : 0, this.ship, this.loadout.weapon, firing)) this.onSalvage(id);
      this.salvage.aliens.forEach(alien => {
        this.effects.fillStyle(0xe26fbd).fillRoundedRect(alien.x - 23, alien.y - 12, 46, 25, 6)
          .fillStyle(0xffcf85).fillRect(alien.x - 8, alien.y - 20, 16, 8)
          .fillStyle(0x161b3c).fillRect(alien.x - 15, alien.y - 3, 7, 5).fillRect(alien.x + 8, alien.y - 3, 7, 5);
      });
      for (const shot of this.salvage.shots) this.effects.fillStyle(this.loadout.weapon === 'prism' ? 0xdac0ff : 0x8cebe0).fillRect(shot.x - shot.width / 2, shot.y - shot.height / 2, shot.width, shot.height);
      this.surface.dataset.salvageTargets = JSON.stringify(this.salvage.aliens.map(alien => ({ x: Math.round(alien.x), y: Math.round(alien.y) })));
      this.surface.dataset.activeShots = String(this.salvage.shots.length);
    }
    if (performance.now() - this.reportAt > 100) {
      this.reportAt = performance.now();
      this.report();
    }
  }

  resetShip(): void {
    const point = clampShip({ x: 360, y: 1030 });
    this.ship?.setPosition(point.x, point.y);
  }

  setFiring(firing: boolean): void { this.firing = firing; }
}
