import type { Loadout } from '../learning/progression';
export class SalvageFlight {
  readonly aliens = Array.from({ length: 7 }, (_, i) => ({ id: crypto.randomUUID(), x: 55 + i * 103, y: -i * 210 - 90 }));
  readonly shots: Array<{ x: number; y: number; width: number; height: number }> = [];
  private nextShot = 0;
  constructor(private readonly random = Math.random) {}
  update(dt: number, ship: { x: number; y: number }, weapon: Loadout['weapon'], firing: boolean): string[] {
    if (dt <= 0) return [];
    this.nextShot -= dt;
    if (firing && this.nextShot <= 0) {
      this.nextShot = .2;
      for (const offset of weapon === 'twin' ? [-22, 22] : [0]) this.shots.push({ x: ship.x + offset, y: ship.y - 45, width: weapon === 'prism' ? 16 : 4, height: weapon === 'prism' ? 70 : 18 });
    }
    const awards: string[] = [];
    for (const shot of this.shots) shot.y -= 600 * dt;
    for (const alien of this.aliens) {
      alien.y += 105 * dt;
      if (alien.y > 1300) this.respawn(alien);
      const hit = this.shots.find(shot => shot.y > -80 && Math.abs(shot.x - alien.x) <= 23 + shot.width / 2
        && Math.abs(shot.y - alien.y) <= 13 + shot.height / 2);
      if (hit) { awards.push(alien.id); hit.y = -200; this.respawn(alien); }
    }
    for (let i = this.shots.length - 1; i >= 0; i--) if (this.shots[i].y < -80) this.shots.splice(i, 1);
    return awards;
  }
  private respawn(alien: { id: string; x: number; y: number }) { alien.id = crypto.randomUUID(); alien.x = 45 + this.random() * 630; alien.y = -120 - this.random() * 420; }
}
