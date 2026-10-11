import Phaser from 'phaser';
import defaults from '../../../default-config.json';
import { ActiveClock, clampShip, relativeDrag, steer, type Point } from '../../platform/flight';

export class FlightScene extends Phaser.Scene {
  private ship!: Phaser.GameObjects.Image;
  private effects!: Phaser.GameObjects.Graphics;
  private keys?: Record<string, Phaser.Input.Keyboard.Key>;
  private drag?: Point;
  private readonly clock = new ActiveClock(() => performance.now());
  private lastElapsed = 0;
  private reportAt = 0;
  private readonly stars = Array.from({ length: 70 }, (_, i) => ({
    x: (i * 173 + 41) % defaults.display.logicalWidth,
    y: (i * 227 + 93) % defaults.display.logicalHeight,
    speed: 22 + (i % 4) * 18,
  }));

  constructor(private readonly surface: HTMLElement, private readonly onPause: () => void) {
    super('flight-check');
    this.clock.setPaused('focus', true);
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#080f24');
    const planet = this.add.graphics();
    planet.fillStyle(0x162855).fillCircle(610, 240, 146);
    planet.lineStyle(3, 0x38599c).strokeCircle(610, 240, 146);
    planet.lineStyle(18, 0x1e3a70, 0.5).strokeEllipse(600, 240, 420, 90);
    const guide = this.add.graphics();
    guide.lineStyle(1, 0x26426a, 0.5).strokeRoundedRect(28, 704, 664, 484, 24);

    // Original procedural placeholder art for the platform spike, not final production art.
    const art = this.add.graphics();
    art.fillStyle(0x243957).fillRect(12, 4, 8, 24);
    art.fillStyle(0x5c8cd7).fillRect(4, 16, 24, 12);
    art.fillStyle(0xd0e7f5).fillRect(12, 8, 8, 20).fillRect(8, 20, 16, 8);
    art.fillStyle(0x7af5df).fillRect(14, 8, 4, 8);
    art.fillStyle(0xfacb70).fillRect(4, 24, 4, 4).fillRect(24, 24, 4, 4);
    art.generateTexture('scout-placeholder', 32, 32);
    art.destroy();
    this.effects = this.add.graphics();
    this.ship = this.add.image(360, 1030, 'scout-placeholder').setScale(3);

    this.keys = this.input.keyboard?.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT', false) as typeof this.keys;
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
    this.report();
  }

  private focused(): boolean { return document.activeElement === this.surface; }

  setPaused(reason: string, paused: boolean): void {
    this.clock.setPaused(reason, paused);
    this.lastElapsed = this.clock.tick();
    if (paused) {
      this.drag = undefined;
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
    for (const star of this.stars) {
      star.y = (star.y + star.speed * seconds) % defaults.display.logicalHeight;
      this.effects.fillStyle(star.speed > 60 ? 0xa6ccf4 : 0x43597c)
        .fillRect(star.x, star.y, star.speed > 60 ? 3 : 2, star.speed > 60 ? 6 : 2);
    }
    this.effects.fillStyle(0x75edda, 0.7).fillRect(this.ship.x - 7, this.ship.y + 38, 14, 20 + Math.sin(elapsed / 90) * 6);
    for (let i = 0; i < 6; i++) {
      const y = this.ship.y - 45 - ((elapsed * 0.5 + i * 170) % 1050);
      if (y > 0) this.effects.fillStyle(0x8cebe0, 0.65).fillRect(this.ship.x - 2, y, 4, 16);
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
}
