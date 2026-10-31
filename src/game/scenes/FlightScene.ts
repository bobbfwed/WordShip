import Phaser from 'phaser';
import defaults from '../../../default-config.json';
import { ActiveClock, clampShip, relativeDrag, steer, type Point } from '../../platform/flight';
import { canonicalItemId, type Loadout } from '../../learning/progression';
import { createMapLayers, drawScenery, loadMapLayers, parallaxRates } from '../scenery';
import { createTrailEmitter, queueTrailAsset, type TrailEmitterHandle } from '../../expansion/trails';
import { weaponProjectilePath, type WeaponId } from '../../expansion/combat';
import type { WordAudio } from '../../audio/words';
import { SalvageFlight } from '../salvageFlight';
import { createShipContainer, queueShipLayers } from '../../expansion/shipRenderer';
import { SalvagePickups, type CollectedSalvage } from '../salvagePickups';
import { drawSalvage } from '../drawSalvage';

export class FlightScene extends Phaser.Scene {
  private ship!: Phaser.GameObjects.Container;
  private effects!: Phaser.GameObjects.Graphics;
  private scenery!: Phaser.GameObjects.Graphics;
  private mapLayers: Phaser.GameObjects.TileSprite[] = [];
  private projectileSprites: Phaser.GameObjects.Image[] = [];
  private trailEmitter?: TrailEmitterHandle;
  private keys?: Record<string, Phaser.Input.Keyboard.Key>;
  private drag?: Point;
  private readonly clock = new ActiveClock(() => performance.now());
  private lastElapsed = 0;
  private reportAt = 0;
  private firing = false;
  private readonly salvage = new SalvageFlight();
  private readonly pickups = new SalvagePickups();
  private readonly stars = Array.from({ length: 70 }, (_, i) => ({
    x: (i * 173 + 41) % defaults.display.logicalWidth,
    y: (i * 227 + 93) % defaults.display.logicalHeight,
    speed: 90 + (i % 4) * 45,
  }));

  constructor(private readonly surface: HTMLElement, private readonly onPause: () => void, private readonly loadout: Loadout,
    private readonly salvageMode = false, private readonly onSalvage: (item: CollectedSalvage) => void = () => {}, private readonly audio?: WordAudio,
    private readonly reduced = false) {
    super(salvageMode ? 'salvage-run' : 'flight-check');
    this.clock.setPaused('focus', true);
  }

  preload(): void {
    this.load.on('loaderror', (file: { key?: string; src?: string }) => { this.surface.dataset.assetError = file.src ?? file.key ?? 'selected flight asset'; });
    queueShipLayers(this, this.loadout, 'flight-ship');
    const weapon = canonicalItemId('weapon', this.loadout.weapon) as WeaponId;
    queueTrailAsset(this, this.loadout.trail, 'flight');
    loadMapLayers(this, this.loadout.map, 'flight-map');
    this.load.image('flight-projectile', weaponProjectilePath(weapon));
  }

  create(): void {
    this.cameras.main.setBackgroundColor(canonicalItemId('map', this.loadout.map) === 'map.ice-ring' ? '#0b1c32' : '#080f24');
    this.scenery = this.add.graphics();
    this.mapLayers = createMapLayers(this, 'flight-map');
    const guide = this.add.graphics();
    guide.lineStyle(1, 0x26426a, 0.5).strokeRoundedRect(28, 704, 664, 484, 24);

    this.effects = this.add.graphics();
    this.ship = createShipContainer(this, 360, 1030, this.loadout, 'flight-ship');
    this.trailEmitter = createTrailEmitter(this, this.ship, this.loadout.trail, { keyPrefix: 'flight', reducedMotion: this.reduced });
    this.projectileSprites = Array.from({ length: 96 }, () => this.add.image(0, 0, 'flight-projectile').setVisible(false).setDepth(2));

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
      this.audio?.setQuiet(true);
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
    const speechActive = typeof speechSynthesis !== 'undefined' && speechSynthesis.speaking;
    const audioQuiet = !this.salvageMode || this.clock.paused || !this.focused() || speechActive;
    this.audio?.setQuiet(audioQuiet);
    if (!this.clock.paused && this.focused() && this.keys) {
      const down = (first: string, second: string) => Number(this.keys![first].isDown || this.keys![second].isDown);
      const moved = steer(this.ship, {
        x: down('D', 'RIGHT') - down('A', 'LEFT'),
        y: down('S', 'DOWN') - down('W', 'UP'),
      }, seconds);
      this.ship.setPosition(moved.x, moved.y);
    }
    this.effects.clear();
    this.scenery.clear(); this.mapLayers.forEach((layer, index) => { layer.tilePositionY = elapsed / 1000 * parallaxRates(this.reduced)[index]; });
    drawScenery(this.scenery, this.loadout.map, elapsed / 1000, this.reduced, this.salvageMode);
    if (canonicalItemId('map', this.loadout.map) === 'map.starfield') for (const star of this.stars) {
      star.y = (star.y + star.speed * seconds) % defaults.display.logicalHeight;
      this.effects.fillStyle(star.speed > 60 ? 0xa6ccf4 : 0x43597c)
        .fillRect(star.x, star.y, 2, Math.round(star.speed / 12));
    }
    this.trailEmitter?.update(seconds, this.reduced);
    if (this.salvageMode) {
      const active = !this.clock.paused && this.focused(), firing = defaults.gameplay.autoFire || this.firing || Boolean(this.keys?.SPACE.isDown);
      this.salvage.update(active ? seconds : 0, this.ship, this.loadout.weapon, firing);
      for (const item of this.salvage.drops) this.pickups.drop(item.id, item.x, item.y);
      for (const item of this.pickups.update(active ? seconds : 0, this.ship)) this.onSalvage(item);
      drawSalvage(this.effects, this.pickups.items, this.reduced);
      if (active && this.salvage.didFire) this.audio?.playCombat(canonicalItemId('weapon', this.loadout.weapon));
      this.salvage.aliens.filter(alien => alien.active).forEach(alien => {
        this.effects.fillStyle(0xe26fbd).fillRoundedRect(alien.x - 23, alien.y - 12, 46, 25, 6)
          .fillStyle(0xffcf85).fillRect(alien.x - 8, alien.y - 20, 16, 8)
          .fillStyle(0x161b3c).fillRect(alien.x - 15, alien.y - 3, 7, 5).fillRect(alien.x + 8, alien.y - 3, 7, 5);
        if (alien.hp < alien.maxHp) this.effects.fillStyle(0x271f38).fillRect(alien.x - 20, alien.y - 27, 40, 4)
          .fillStyle(0x7effcb).fillRect(alien.x - 20, alien.y - 27, 40 * alien.hp / alien.maxHp, 4);
      });
      this.projectileSprites.forEach((sprite, index) => { const shot = this.salvage.shots[index]; if (!shot) { sprite.setVisible(false); return; }
        sprite.setVisible(true).setPosition(shot.x, shot.y).setScale(shot.width >= 16 ? .9 : .62); });
      if (this.salvage.beams.length) for (const beam of this.salvage.beams) this.effects.fillStyle(0xf66ee7,.82).fillRect(beam.x - 13, 0, 26, beam.y);
      this.surface.dataset.salvageTargets = JSON.stringify(this.salvage.aliens.filter(alien => alien.active).map(alien => ({ x: Math.round(alien.x), y: Math.round(alien.y) })));
      this.surface.dataset.activeShots = String(this.salvage.activeShotCount);
      this.surface.dataset.salvagePickups = JSON.stringify(this.pickups.items.map(item => ({ x: Math.round(item.x), y: Math.round(item.y) })));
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
