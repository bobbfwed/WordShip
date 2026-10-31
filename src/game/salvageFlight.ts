import type { Loadout } from '../learning/progression';
import { canonicalItemId } from '../learning/progression';
import { CombatPatterns, type WeaponId, weaponCombatDifficulty } from '../expansion/combat';

export class SalvageFlight {
  readonly drops: Array<{ id: string; x: number; y: number }> = [];
  readonly aliens = Array.from({ length: 10 }, (_, i) => ({ id: crypto.randomUUID(), x: 55 + i * 68, y: -i * 210 - 90, hp: 1, maxHp: 1, active: i < 7 }));
  private readonly combat = new CombatPatterns();
  private weapon: WeaponId = 'weapon.pulse-blaster';
  private targetCount = 7;
  private fired = false;
  get difficulty() { return weaponCombatDifficulty(this.weapon); }
  get didFire(): boolean { return this.fired; }
  get activeShotCount(): number { return this.combat.activeCount; }
  get beams() { return this.combat.beams; }
  constructor(private readonly random = Math.random) {}

  get shots(): Array<{ x: number; y: number; width: number; height: number }> {
    return this.combat.projectiles.map(shot => ({ x: shot.x, y: shot.y,
      width: shot.weapon === 'weapon.prism-lance' || shot.weapon === 'weapon.comet-lance' ? 16 : 6,
      height: shot.weapon === 'weapon.prism-lance' || shot.weapon === 'weapon.comet-lance' ? 70 : 20 }));
  }

  update(dt: number, ship: { x: number; y: number }, weapon: Loadout['weapon'], firing: boolean): string[] {
    this.drops.length = 0;
    this.fired = false;
    if (dt <= 0) return [];
    const previousWeapon = this.weapon;
    this.weapon = canonicalItemId('weapon', weapon) as WeaponId;
    const difficulty = this.difficulty; this.targetCount = difficulty.enemyCount;
    this.aliens.forEach((alien, index) => { alien.active = index < this.targetCount;
      if (previousWeapon !== this.weapon) alien.hp = alien.maxHp = difficulty.enemyHealth;
      else if (!alien.hp || alien.hp < 1) alien.hp = alien.maxHp = difficulty.enemyHealth;
    });
    const salvageSpeed = 105 + Math.max(0, difficulty.enemySpeed - 150);
    for (const alien of this.aliens) if (alien.active) {
      alien.y += salvageSpeed * dt;
      if (alien.y > 1300) this.respawn(alien, difficulty.enemyHealth);
    }
    const enemies = this.aliens.map((alien, id) => ({ id, x: alien.x, y: alien.y, active: alien.active }));
    this.fired = this.combat.fire(this.weapon, ship, enemies, dt, firing).length > 0;
    const hitIndices = this.combat.step(dt, enemies);
    const awards: string[] = [];
    for (const id of hitIndices) {
      const alien = this.aliens[id]; if (!alien) continue;
      alien.hp--;
      if (alien.hp > 0) continue;
      awards.push(alien.id); this.drops.push({ id: alien.id, x: alien.x, y: alien.y }); this.respawn(alien, difficulty.enemyHealth);
    }
    return awards;
  }

  private respawn(alien: { id: string; x: number; y: number; hp: number; maxHp: number; active: boolean }, hp: number): void {
    alien.id = crypto.randomUUID(); alien.x = 45 + this.random() * 630; alien.y = -120 - this.random() * 420; alien.hp = alien.maxHp = hp; alien.active = true;
  }
}
