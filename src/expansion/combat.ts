import behaviorCatalog from './behavior-catalog.json';

/** Pure, bounded combat pattern simulation. Targets passed here are combat enemies only. */
export type CombatPoint = { id: number; x: number; y: number; active: boolean; radius?: number };
export type WeaponId = `weapon.${string}`;
export type PulseId = `pulse.${string}`;
export type Projectile = {
  id: number; weapon: WeaponId; x: number; y: number; originX: number; originY: number; vx: number; vy: number;
  age: number; ttl: number; phase: number; side: number; bounces: number; hitIds: number[]; echo?: boolean;
};
export type Beam = { x: number; y: number; age: number; tick: number };
export type PulseVisual = { id: PulseId; age: number; duration: number; delay: number; x: number; y: number; hitIds: number[]; tick: number;
  side?: number; targetId?: number; strikeWait?: number; shattered?: boolean; echoOf?: PulseId; links?: Array<{ x: number; y: number; toX: number; toY: number }>;
  echoVolley?: { weapon: WeaponId; beam: boolean; shots: Array<{ dx: number; dy: number; vx: number; vy: number; ttl: number; phase: number; side: number }> };
  echoSpawned?: boolean };
type EchoVolley = NonNullable<PulseVisual['echoVolley']>;

export const WEAPON_IDS: WeaponId[] = [
  'weapon.pulse-blaster','weapon.twin-needles','weapon.triple-spear','weapon.quad-rail','weapon.fivefold-fan','weapon.stream-laser',
  'weapon.hookcaster','weapon.boomerang-discs','weapon.zigzag-volt','weapon.prism-lance','weapon.meteor-mortar','weapon.helix-coils',
  'weapon.sidewinder','weapon.crossfire','weapon.seeker-drones','weapon.orbit-blades','weapon.ricochet-pins','weapon.frost-lattice',
  'weapon.chain-spark','weapon.firefly-swarm','weapon.burst-cannon','weapon.saw-discs','weapon.wave-repeater','weapon.comet-lance',
];
export const PULSE_IDS: PulseId[] = ['pulse.nova-burst','pulse.shock-ring','pulse.frost-time','pulse.chain-thunder','pulse.comet-rain',
  'pulse.gravity-well','pulse.prism-blossom','pulse.twin-guardian','pulse.solar-wall','pulse.chrono-echo'];
export function weaponProjectilePath(id: WeaponId): string { return `/assets/expansion/weapons/projectiles/${id.replace(/^weapon\./, '')}.png`; }
export function pulseFramePath(id: PulseId, frame: number): string { return `/assets/expansion/pulses/frames/${id.replace(/^pulse\./, '')}-${String(Math.max(0, Math.min(5, Math.floor(frame)))).padStart(2,'0')}.png`; }
export function pulseFrameIndex(age: number, duration: number): number { return Math.max(0, Math.min(5, Math.floor(Math.max(0, age) / Math.max(.001, duration) * 6))); }

export type WeaponDifficulty = { tier: number; enemyCount: number; enemyHealth: number; enemySpeed: number };
export const COMBAT_DIFFICULTY = { baseEnemies: 7, maxEnemies: 10, enemyHealthPerEightUnlocks: 1, baseEnemySpeed: 150, speedPerSixUnlocks: 5 } as const;
export function weaponCombatDifficulty(weapon: WeaponId): WeaponDifficulty {
  const rank = Math.max(0, WEAPON_IDS.indexOf(weapon));
  const tier = Math.floor(rank / 3);
  return {
    tier,
    enemyCount: Math.min(COMBAT_DIFFICULTY.maxEnemies, COMBAT_DIFFICULTY.baseEnemies + Math.floor(rank * 3 / 23)),
    enemyHealth: 1 + Math.floor(rank / 8) * COMBAT_DIFFICULTY.enemyHealthPerEightUnlocks,
    enemySpeed: COMBAT_DIFFICULTY.baseEnemySpeed + Math.floor(rank / 6) * COMBAT_DIFFICULTY.speedPerSixUnlocks,
  };
}

const CATALOG = behaviorCatalog.weapons as Record<WeaponId, { motionAlgorithm: string; cadenceClass: string; params: Record<string, unknown> }>;
function cadenceInterval(weapon: WeaponId): number {
  switch (CATALOG[weapon].cadenceClass) {
    case 'rapid': return .12;
    case 'moderate': return .44;
    case 'slow': return .72;
    case 'continuous': return .06;
    case 'salvo': return .92;
    default: return .2;
  }
}
const capDt = (dt: number) => Math.max(0, Math.min(.05, Number.isFinite(dt) ? dt : 0));
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));

export class CombatPatterns {
  readonly projectiles: Projectile[] = [];
  readonly beams: Beam[] = [];
  readonly pulses: PulseVisual[] = [];
  private nextId = 1;
  private fireClock = 0;
  private burstCount = 0;
  private cometCharge = 0;
  private lastBeamTick = 0;
  private readonly pendingHits = new Set<number>();
  private readonly delayed: { projectile: Projectile; wait: number }[] = [];
  private readonly projectilePool: Projectile[] = [];
  private burstWait = 0;
  private burstIndex = -1;
  private burstRest = 0;
  private activeWeapon?: WeaponId;
  private hasFired = false;
  private lastDamagePulse?: PulseId;
  private lastVolley?: EchoVolley;
  private chronoSource?: string;
  private readonly cap = 96;
  get charging(): boolean { return this.cometCharge > 0; }
  get queuedCount(): number { return this.delayed.length; }
  get lastVolleyWeapon(): WeaponId | undefined { return this.lastVolley?.weapon; }
  get lastChronoSource(): string | undefined { return this.chronoSource; }

  fire(weapon: WeaponId, ship: { x: number; y: number }, enemies: CombatPoint[], dt: number, enabled: boolean): number[] {
    const step = capDt(dt);
    const remember = (ids: number[]) => { if (ids.length) this.rememberVolley(weapon, ship, ids); return ids; };
    if (this.activeWeapon !== weapon) { this.activeWeapon = weapon; this.fireClock = cadenceInterval(weapon); this.hasFired = false; this.burstIndex = -1; this.burstRest = 0; }
    this.fireClock += step;
    if (!enabled) { this.stop(); return []; }
    if (weapon === 'weapon.stream-laser') {
      let beam = this.beams[0];
      if (!beam) { beam = { x: ship.x, y: ship.y - 38, age: 0, tick: 0 }; this.beams.push(beam); }
      this.lastVolley = { weapon, beam: true, shots: [] };
      beam.x = ship.x; beam.y = ship.y - 38; beam.age += step; beam.tick += step;
      if (beam.tick >= .24) { beam.tick %= .24; this.lastBeamTick += 1; for (const id of this.lineTargets(beam.x, beam.y, enemies, 26, 1250)) this.pendingHits.add(id); return [this.lastBeamTick]; }
      return [];
    }
    if (weapon === 'weapon.comet-lance') {
      this.cometCharge += step;
      if (this.cometCharge < Number(CATALOG[weapon].params.chargeMs) / 1000) return [];
      this.cometCharge = 0;
    }
    if (weapon === 'weapon.burst-cannon') {
      if (this.burstIndex >= 0) {
        this.burstWait -= step;
        if (this.burstWait > 0) return [];
        const shot = remember(this.spawnVolley(weapon, ship, [0])); this.burstIndex++;
        if (this.burstIndex >= Number(CATALOG[weapon].params.pulses)) { this.burstIndex = -1; this.burstRest = Number(CATALOG[weapon].params.restAfterMs) / 1000; }
        else this.burstWait = Number(CATALOG[weapon].params.pulseSeparationMs) / 1000;
        return shot;
      }
      this.burstRest = Math.max(0, this.burstRest - step);
      if (this.burstRest || (!this.hasFired && this.fireClock < .8) || (this.hasFired && this.fireClock < .1)) return [];
      this.fireClock = 0; this.burstIndex = 1; this.burstWait = Number(CATALOG[weapon].params.pulseSeparationMs) / 1000;
      this.hasFired = true;
      return remember(this.spawnVolley(weapon, ship, [0]));
    }
    const gap = cadenceInterval(weapon);
    if (this.hasFired && this.fireClock < gap) return [];
    this.fireClock %= gap;
    this.hasFired = true;
    const angles = this.angles(weapon);
    const params = CATALOG[weapon].params;
    if (weapon === 'weapon.frost-lattice') {
      const columns = Number(params.columns), rows = Number(params.rows), spacing = Number(params.waveSpacingMs) / 1000;
      const xOffsets = Array.from({ length: columns }, (_, i) => (i - (columns - 1) / 2) * 24);
      const first = this.spawnVolley(weapon, ship, xOffsets.map(() => 0), enemies, xOffsets);
      for (let row = 1; row < rows; row++) for (const x of xOffsets) this.queueProjectile(weapon, ship, 0, x, row * spacing, enemies);
      return remember(first);
    }
    if (weapon === 'weapon.zigzag-volt') return remember(this.spawnVolley(weapon, ship, [-.08, .08], enemies));
    if (weapon === 'weapon.crossfire') return remember(this.spawnVolley(weapon, ship,
      Array.from(CATALOG[weapon].params.anglesDeg as number[], degree => degree * Math.PI / 180), enemies,
      CATALOG[weapon].params.originsX as number[]));
    if (weapon === 'weapon.sidewinder') return remember(this.spawnVolley(weapon, ship, [-.1, .1], enemies,
      [-1, 1].map(side => side * Number(CATALOG[weapon].params.sideOffsetPx))));
    if (['weapon.boomerang-discs','weapon.meteor-mortar','weapon.ricochet-pins','weapon.saw-discs'].includes(weapon)) return remember(this.spawnVolley(weapon, ship, [-.07,.07], enemies));
    return remember(this.spawnVolley(weapon, ship, angles, enemies));
  }

  private rememberVolley(weapon: WeaponId, ship: { x: number; y: number }, ids: number[]): void {
    const selected = new Set(ids), shots = this.projectiles.filter(projectile => selected.has(projectile.id)).slice(0, 12)
      .map(projectile => ({ dx: projectile.originX - ship.x, dy: projectile.originY - ship.y, vx: projectile.vx, vy: projectile.vy,
        ttl: projectile.ttl, phase: projectile.phase, side: projectile.side }));
    if (shots.length) this.lastVolley = { weapon, beam: false, shots };
  }

  private angles(weapon: WeaponId): number[] {
    switch (weapon) {
      case 'weapon.twin-needles': case 'weapon.quad-rail': return Array.from(CATALOG[weapon].params.anglesDeg as number[], d => d * Math.PI / 180);
      case 'weapon.triple-spear': case 'weapon.fivefold-fan': return Array.from(CATALOG[weapon].params.anglesDeg as number[], d => d * Math.PI / 180);
      case 'weapon.hookcaster': case 'weapon.sidewinder': return [-.1, .1];
      case 'weapon.helix-coils': return [-.07, .07];
      case 'weapon.frost-lattice': return [-.22, -.11, 0, .11, .22];
      case 'weapon.firefly-swarm': case 'weapon.seeker-drones': return [-.1, .1];
      case 'weapon.orbit-blades': return [-.24, .24];
      case 'weapon.prism-lance': case 'weapon.comet-lance': return [0];
      case 'weapon.pulse-blaster': case 'weapon.meteor-mortar': case 'weapon.ricochet-pins': case 'weapon.chain-spark':
      case 'weapon.saw-discs': case 'weapon.wave-repeater': case 'weapon.boomerang-discs': case 'weapon.zigzag-volt': return [0];
      default: return [0];
    }
  }

  private spawnVolley(weapon: WeaponId, ship: { x: number; y: number }, angles: number[], enemies: CombatPoint[] = [], offsets?: number[]): number[] {
    const firstId = this.nextId;
    const spawned: Projectile[] = [];
    const params = CATALOG[weapon].params;
    const count = weapon === 'weapon.firefly-swarm' ? Number(params.firefliesPerVolley)
      : weapon === 'weapon.seeker-drones' ? Number(params.dronesPerVolley)
      : weapon === 'weapon.meteor-mortar' ? Number(params.shells)
      : weapon === 'weapon.ricochet-pins' ? Number(params.pelletsPerVolley)
      : weapon === 'weapon.saw-discs' ? Number(params.discsPerVolley)
      : weapon === 'weapon.boomerang-discs' ? Number(params.branches)
      : angles.length;
    const perWeaponCap = Number(params.maxActive ?? (weapon === 'weapon.prism-lance' ? 8 : weapon === 'weapon.ricochet-pins' ? 10 : this.cap));
    const activeOfWeapon = this.projectiles.filter(projectile => projectile.weapon === weapon).length + this.delayed.filter(projectile => projectile.projectile.weapon === weapon).length;
    for (let i = 0; i < count && this.projectiles.length < this.cap; i++) {
      if (activeOfWeapon + spawned.length >= perWeaponCap) break;
      const angle = angles[i % angles.length], phase = weapon === 'weapon.zigzag-volt' ? i * Math.PI : i * 1.37 + this.nextId * .17;
      const target = (weapon === 'weapon.seeker-drones' || weapon === 'weapon.firefly-swarm')
        ? [...enemies].filter(e => e.active).sort((a, b) => Math.hypot(a.x - ship.x, a.y - ship.y) - Math.hypot(b.x - ship.x, b.y - ship.y) || a.id - b.id)[i % Math.max(1, enemies.filter(e => e.active).length)] : undefined;
      const speed = weapon === 'weapon.meteor-mortar' ? 450 : weapon === 'weapon.seeker-drones' ? 280 : weapon === 'weapon.firefly-swarm' ? 250 : weapon === 'weapon.saw-discs' ? 620 : weapon === 'weapon.wave-repeater' ? 560 : 900;
      const originValues = offsets ?? (Array.isArray(params.originX) ? params.originX as number[] : []);
      const originX = originValues[i % Math.max(1, originValues.length)] ?? 0;
      const proj = this.acquire(weapon, ship.x + originX, ship.y - 42,
        Math.sin(angle) * speed, -Math.cos(angle) * speed, phase, Math.sign(angle) || (i % 2 ? 1 : -1));
      if (!proj) break;
      if (target) { proj.vx = (target.x - proj.x) * .55; proj.vy = Math.min(-110, (target.y - proj.y) * .55); }
      this.projectiles.push(proj); spawned.push(proj);
    }
    return this.projectiles.filter(projectile => projectile.id >= firstId).map(projectile => projectile.id);
  }

  private queueProjectile(weapon: WeaponId, ship: { x: number; y: number }, angle: number, offsetX: number, wait: number, _enemies: CombatPoint[]): void {
    if (this.projectiles.length + this.delayed.length >= this.cap) return;
    const projectile = this.acquire(weapon, ship.x + offsetX, ship.y - 42, Math.sin(angle) * 900, -Math.cos(angle) * 900, 0, 0);
    if (!projectile) return;
    this.delayed.push({ projectile, wait });
  }

  private acquire(weapon: WeaponId, x: number, y: number, vx: number, vy: number, phase: number, side: number): Projectile | undefined {
    if (this.projectiles.length + this.delayed.length >= this.cap) return;
    const p = this.projectilePool.pop() ?? { id: 0, weapon, x: 0, y: 0, originX: 0, originY: 0, vx: 0, vy: 0, age: 0, ttl: 1, phase: 0, side: 0, bounces: 0, hitIds: [] };
    p.id = this.nextId++; p.weapon = weapon; p.x = p.originX = x; p.y = p.originY = y; p.vx = vx; p.vy = vy; p.age = 0;
    const params = CATALOG[weapon].params;
    p.ttl = weapon === 'weapon.boomerang-discs' ? (Number(params.outboundMs) + Number(params.returnMs)) / 1000
      : weapon === 'weapon.orbit-blades' ? Number(params.launchEveryMs) / 1000 * 2
      : weapon === 'weapon.wave-repeater' ? .72 : weapon === 'weapon.comet-lance' ? 1.4
      : weapon === 'weapon.seeker-drones' || weapon === 'weapon.firefly-swarm' ? Number(params.ttlMs) / 1000
      : weapon === 'weapon.ricochet-pins' ? Number(params.maxLifetimeMs) / 1000 : 1.8;
    p.phase = phase; p.side = side; p.bounces = 0; p.hitIds.length = 0; p.echo = false;
    return p;
  }

  step(dt: number, enemies: CombatPoint[], bounds = { left: 12, right: 708, top: 0, bottom: 1240 }): number[] {
    const step = capDt(dt);
    // Paused scenes commonly continue rendering with dt=0. Do not resolve collision,
    // queued hit IDs, delayed launches, or Pulse ticks until active time resumes.
    if (step <= 0) return [];
    const hits = new Set<number>(this.pendingHits); this.pendingHits.clear();
    for (let i = this.delayed.length - 1; i >= 0; i--) { const entry = this.delayed[i]; entry.wait -= step; if (entry.wait <= 0) { if (this.projectiles.length < this.cap) this.projectiles.push(entry.projectile); this.delayed.splice(i,1); } }
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i]; p.age += step;
      const t = p.age;
      switch (p.weapon) {
        case 'weapon.hookcaster': { const fraction = clamp(t / Number(CATALOG[p.weapon].params.flightTimeFraction),0,1); p.x = p.originX + p.side * Number(CATALOG[p.weapon].params.amplitudePx) * Math.sin(Math.PI * fraction); p.y = p.originY - 850 * t; break; }
        case 'weapon.boomerang-discs': { const outbound = Number(CATALOG[p.weapon].params.outboundMs) / 1000, returning = Number(CATALOG[p.weapon].params.returnMs) / 1000; const cycle = outbound + returning, fraction = clamp(t / cycle,0,1); p.x = p.originX + p.side * 125 * Math.sin(Math.PI * fraction); p.y = p.originY - 330 * Math.sin(Math.PI * fraction); break; }
        case 'weapon.zigzag-volt': { const hz = Number(CATALOG[p.weapon].params.cyclesPerSecond); p.x = p.originX + Number(CATALOG[p.weapon].params.amplitudePx) * Math.sin(t * hz * Math.PI * 2 + p.phase); break; }
        case 'weapon.meteor-mortar': p.vy += 740 * step; p.vx += p.side * 40 * step; break;
        case 'weapon.helix-coils': p.x = p.originX + Number(CATALOG[p.weapon].params.amplitudePx) * Math.sin(t * Number(CATALOG[p.weapon].params.cyclesPerSecond) * Math.PI * 2 + p.phase); break;
        case 'weapon.sidewinder': { const params = CATALOG[p.weapon].params; const f = clamp(t / p.ttl,0,1); p.x = p.originX + p.side * Number(params.arcAmplitudePx) * Math.sin(Math.PI * f); p.y = p.originY - 760 * t; break; }
        case 'weapon.crossfire': p.vx = p.side * 320; p.vy = -760; break;
        case 'weapon.seeker-drones': case 'weapon.firefly-swarm': {
          const target = enemies.filter(e => e.active && !p.hitIds.includes(e.id)).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y) || a.id - b.id)[0];
          if (target) {
            const desired = Math.atan2(target.y - p.y, target.x - p.x), current = Math.atan2(p.vy, p.vx);
            let delta = (desired - current + Math.PI * 3) % (Math.PI * 2) - Math.PI;
            const maxTurn = (p.weapon === 'weapon.seeker-drones' ? Number(CATALOG[p.weapon].params.turnRateDegPerSec) : 220) * Math.PI / 180 * step;
            delta = clamp(delta, -maxTurn, maxTurn);
            const speed = p.weapon === 'weapon.seeker-drones' ? 500 : 430;
            p.vx = Math.cos(current + delta) * speed; p.vy = Math.sin(current + delta) * speed;
          }
          break;
        }
        case 'weapon.orbit-blades': if (t < .22) { p.vx = Math.cos(t * 18 + p.phase) * 460; p.vy = Math.sin(t * 18 + p.phase) * 460 - 240; } else p.vy = -760; break;
        case 'weapon.ricochet-pins': if (p.x < bounds.left || p.x > bounds.right) { p.x = clamp(p.x,bounds.left,bounds.right); p.vx *= -1; p.bounces++; } break;
        case 'weapon.saw-discs': p.x = p.originX + Math.sin(t * Number(CATALOG[p.weapon].params.visualRotationDegPerSec) * Math.PI / 180 + p.phase) * 45; break;
        case 'weapon.wave-repeater': p.x = p.originX + Math.sin(t * 6 + p.phase) * (Number(CATALOG[p.weapon].params.widthEndPx) - Number(CATALOG[p.weapon].params.widthStartPx)) * .2; p.vy = -480 + t * 170; break;
      }
      const positionalX = ['weapon.hookcaster','weapon.boomerang-discs','weapon.zigzag-volt','weapon.helix-coils','weapon.sidewinder','weapon.saw-discs','weapon.wave-repeater'].includes(p.weapon);
      const positionalY = ['weapon.hookcaster','weapon.boomerang-discs','weapon.sidewinder'].includes(p.weapon);
      if (!positionalX) p.x += p.vx * step;
      if (!positionalY) p.y += p.vy * step;
      const maxBounces = p.weapon === 'weapon.ricochet-pins' ? Number(CATALOG[p.weapon].params.maxBounces) : 0;
      const waveRadius = p.weapon === 'weapon.wave-repeater'
        ? Number(CATALOG[p.weapon].params.widthStartPx) / 2 + clamp(t / p.ttl, 0, 1) * (Number(CATALOG[p.weapon].params.widthEndPx) - Number(CATALOG[p.weapon].params.widthStartPx)) / 2
        : this.radius(p.weapon);
      for (const e of enemies) if (e.active && !p.hitIds.includes(e.id) && Math.hypot(e.x - p.x, e.y - p.y) < waveRadius + (e.radius ?? 0)) {
        const blast = p.weapon === 'weapon.meteor-mortar' ? Number(CATALOG[p.weapon].params.blastRadiusPx) : 0;
        const victims = blast ? enemies.filter(target => target.active && !p.hitIds.includes(target.id)
          && Math.hypot(target.x - e.x, target.y - e.y) <= blast) : [e];
        for (const victim of victims) { hits.add(victim.id); p.hitIds.push(victim.id); }
        if (p.weapon === 'weapon.chain-spark') this.chain(e, enemies, hits, p.hitIds, Number(CATALOG[p.weapon].params.secondaryJumps));
        if (p.weapon === 'weapon.prism-lance' && p.hitIds.length >= Number(CATALOG[p.weapon].params.maxHits)) p.ttl = 0;
        if (!['weapon.prism-lance', 'weapon.wave-repeater', 'weapon.saw-discs'].includes(p.weapon)) p.ttl = 0;
        if (p.ttl <= 0) break;
      }
      if (p.weapon === 'weapon.ricochet-pins' && p.bounces > Number(CATALOG[p.weapon].params.maxBounces)) p.ttl = 0;
      if (p.age >= p.ttl || p.x < bounds.left - 70 || p.x > bounds.right + 70 || p.y < bounds.top - 90 || p.y > bounds.bottom + 90) this.recycle(this.projectiles.splice(i, 1)[0]);
    }
    for (const beam of this.beams) beam.age += step;
    for (let i = this.pulses.length - 1; i >= 0; i--) {
      const pulse = this.pulses[i]; pulse.age += step;
      const age = pulse.age - pulse.delay;
      if (age < 0) continue;
      if (pulse.id === 'pulse.gravity-well' && age < pulse.duration) for (const e of enemies) if (e.active && Math.hypot(e.x - pulse.x, e.y - pulse.y) < 280) { e.x += (pulse.x - e.x) * step * .8; e.y += (pulse.y - e.y) * step * .8; }
      if (pulse.id === 'pulse.frost-time' && age >= .62 && !pulse.shattered) {
        pulse.shattered = true;
        for (const e of enemies) if (e.active && !pulse.hitIds.includes(e.id) && Math.hypot(e.x - pulse.x, e.y - pulse.y) < 360) { pulse.hitIds.push(e.id); hits.add(e.id); }
      }
      if (pulse.id === 'pulse.nova-burst' && age < pulse.duration) {
        const radius = Math.min(800, age / pulse.duration * 900);
        for (const e of enemies) if (e.active && !pulse.hitIds.includes(e.id) && Math.abs(Math.hypot(e.x - pulse.x, e.y - pulse.y) - radius) < 45) { pulse.hitIds.push(e.id); hits.add(e.id); }
      }
      if (pulse.id === 'pulse.shock-ring' && age < pulse.duration) {
        const radius = Math.min(800, age / pulse.duration * 900);
        for (const e of enemies) if (e.active && !pulse.hitIds.includes(e.id) && Math.abs(Math.hypot(e.x - pulse.x, e.y - pulse.y) - radius) < 38) { pulse.hitIds.push(e.id); hits.add(e.id); }
      }
      if (pulse.id === 'pulse.prism-blossom' && age < pulse.duration) {
        const reach = Math.min(850, age / pulse.duration * 1000), rays = 12, tolerance = Math.PI / rays * .7;
        for (const e of enemies) {
          if (!e.active || pulse.hitIds.includes(e.id)) continue;
          const dx = e.x - pulse.x, dy = e.y - pulse.y, distance = Math.hypot(dx, dy), angle = Math.atan2(dy, dx);
          const nearestRay = Math.round(angle / (Math.PI * 2 / rays)) * (Math.PI * 2 / rays);
          const delta = Math.abs((angle - nearestRay + Math.PI * 3) % (Math.PI * 2) - Math.PI);
          if (distance <= reach && distance > 24 && delta < tolerance) { pulse.hitIds.push(e.id); hits.add(e.id); }
        }
      }
      if (pulse.id === 'pulse.solar-wall' && age < pulse.duration) {
        const wallY = pulse.y - age / pulse.duration * 960;
        for (const e of enemies) if (e.active && !pulse.hitIds.includes(e.id) && Math.abs(e.x - pulse.x) < 300 && Math.abs(e.y - wallY) < 46) { pulse.hitIds.push(e.id); hits.add(e.id); }
      }
      if (pulse.id === 'pulse.chain-thunder' && age < .1 && !pulse.shattered) {
        pulse.shattered = true;
        pulse.links = []; let from = { x: pulse.x, y: pulse.y };
        for (let jump = 0; jump < 4; jump++) {
          const target = enemies.filter(item => item.active && item.y >= bounds.top && item.y <= bounds.bottom && !pulse.hitIds.includes(item.id))
            .sort((a,b)=>Math.hypot(a.x-from.x,a.y-from.y)-Math.hypot(b.x-from.x,b.y-from.y)||a.id-b.id)[0];
          if (!target) break;
          pulse.links.push({ x: from.x, y: from.y, toX: target.x, toY: target.y });
          pulse.hitIds.push(target.id); hits.add(target.id); from = target;
        }
      }
      if (pulse.id === 'pulse.comet-rain' && age < pulse.duration) {
        if (pulse.targetId === undefined && age >= .12) {
          const target = enemies.filter(e => e.active && !pulse.hitIds.includes(e.id)).sort((a,b)=>a.y-b.y || a.x-b.x || a.id-b.id)[0];
          if (target) { pulse.targetId = target.id; pulse.x = target.x; pulse.y = target.y; pulse.strikeWait = .12; }
        } else if (pulse.targetId !== undefined) {
          pulse.strikeWait = Math.max(0, (pulse.strikeWait ?? 0) - step);
          if (pulse.strikeWait === 0) { const target = enemies.find(e => e.id === pulse.targetId && e.active); if (target) { pulse.hitIds.push(target.id); hits.add(target.id); } pulse.targetId = undefined; pulse.tick = 0; }
        }
      }
      if (pulse.id === 'pulse.twin-guardian') {
        pulse.tick += step;
        if (pulse.tick >= .38) { pulse.tick -= .38; const droneX = pulse.x + (pulse.side ?? -1) * 54;
          const target = enemies.filter(e => e.active && !pulse.hitIds.includes(e.id)).sort((a,b)=>Math.hypot(a.x-droneX,a.y-pulse.y)-Math.hypot(b.x-droneX,b.y-pulse.y)||a.id-b.id)[0];
          if (target) { pulse.hitIds.push(target.id); hits.add(target.id); } }
      }
      if (pulse.id === 'pulse.chrono-echo' && pulse.echoVolley && age >= .22 && !pulse.echoSpawned) {
        pulse.echoSpawned = true;
        if (pulse.echoVolley.beam) {
          for (const id of this.lineTargets(pulse.x, pulse.y - 38, enemies, 26, 1250)) { pulse.hitIds.push(id); hits.add(id); }
        } else for (const shot of pulse.echoVolley.shots) {
          if (this.projectiles.length + this.delayed.length >= this.cap) break;
          const projectile = this.acquire(pulse.echoVolley.weapon, pulse.x + shot.dx, pulse.y + shot.dy,
            shot.vx, shot.vy, shot.phase, shot.side);
          if (!projectile) break;
          projectile.ttl = Math.min(2.5, Math.max(.05, shot.ttl)); projectile.echo = true;
          this.projectiles.push(projectile);
        }
      }
      if (pulse.id === 'pulse.chrono-echo' && pulse.echoOf && age >= .38 && age < pulse.duration) {
        pulse.shattered = true;
        const radius = Math.min(800, (age - .38) / Math.max(.01, pulse.duration - .38) * 900);
        const echoOf = pulse.echoOf;
        for (const e of enemies) {
          if (!e.active || pulse.hitIds.includes(e.id)) continue;
          const dx = e.x - pulse.x, dy = e.y - pulse.y, distance = Math.hypot(dx, dy);
          let affected = Math.abs(distance - radius) < 55;
          if (echoOf === 'pulse.prism-blossom') {
            const angle = Math.atan2(dy, dx), nearestRay = Math.round(angle / (Math.PI / 6)) * (Math.PI / 6);
            const delta = Math.abs((angle - nearestRay + Math.PI * 3) % (Math.PI * 2) - Math.PI);
            affected = distance <= radius && distance > 24 && delta < Math.PI / 15;
          } else if (echoOf === 'pulse.solar-wall') affected = Math.abs(dx) < 300 && Math.abs(dy + radius) < 55;
          else if (echoOf === 'pulse.frost-time') affected = distance < 360;
          else if (echoOf === 'pulse.chain-thunder') affected = distance < 520;
          if (affected) { pulse.hitIds.push(e.id); hits.add(e.id); }
        }
      }
      if (age >= pulse.duration) this.pulses.splice(i, 1);
    }
    return [...hits];
  }

  activatePulse(id: PulseId, x: number, y: number, previous?: PulseId): void {
    const pulse = id;
    const duration = pulse === 'pulse.frost-time' ? .76 : pulse === 'pulse.twin-guardian' ? 2.7 : pulse === 'pulse.gravity-well' ? 1.8 : pulse === 'pulse.comet-rain' ? 1.2 : pulse === 'pulse.chain-thunder' ? .65 : .85;
    const explicitPrevious = previous && previous !== pulse && PULSE_IDS.includes(previous) ? previous : undefined;
    const echoOf = pulse === 'pulse.chrono-echo' ? (explicitPrevious ?? this.lastDamagePulse) : undefined;
    if (pulse !== 'pulse.chrono-echo') this.lastDamagePulse = pulse;
    const echoVolley = pulse === 'pulse.chrono-echo' && !echoOf && this.lastVolley
      ? { weapon: this.lastVolley.weapon, beam: this.lastVolley.beam, shots: this.lastVolley.shots.map(shot => ({ ...shot })) }
      : undefined;
    if (pulse === 'pulse.chrono-echo') this.chronoSource = echoOf ?? echoVolley?.weapon;
    if (pulse === 'pulse.twin-guardian') {
      for (const side of [-1, 1]) this.pulses.push({ id: pulse, age: 0, duration, delay: 0, x, y, hitIds: [], tick: .18, side });
    } else this.pulses.push({ id: pulse, age: 0, duration, delay: 0, x, y, hitIds: [], tick: 0, echoOf, echoVolley, echoSpawned: false });
    if (pulse === 'pulse.shock-ring') this.pulses.push({ id: pulse, age: 0, duration: .85, delay: .2, x, y, hitIds: [], tick: 0 });
    while (this.pulses.length > 4) this.pulses.shift();
  }

  stop(): void {
    for (const projectile of this.projectiles.splice(0)) this.recycle(projectile);
    for (const entry of this.delayed.splice(0)) this.recycle(entry.projectile);
    this.beams.length = 0; this.pendingHits.clear();
    for (let i = this.pulses.length - 1; i >= 0; i--) if (this.pulses[i].id === 'pulse.chrono-echo') this.pulses.splice(i, 1);
    this.fireClock = 0; this.cometCharge = 0; this.burstIndex = -1; this.burstRest = 0; this.hasFired = false;
  }
  clear(): void { this.stop(); this.pulses.length = 0; }
  get activeCount(): number { return this.projectiles.length + this.beams.length; }
  private radius(id: WeaponId): number { return id === 'weapon.prism-lance' || id === 'weapon.comet-lance' ? 34 : id === 'weapon.meteor-mortar' || id === 'weapon.saw-discs' ? 24 : 17; }
  private lineTargets(x: number, y: number, enemies: CombatPoint[], halfWidth: number, length: number): number[] {
    return enemies.filter(e => e.active && Math.abs(e.x - x) <= halfWidth + (e.radius ?? 0) && e.y >= y - length && e.y <= y).map(e => e.id);
  }
  private recycle(projectile: Projectile): void { projectile.hitIds.length = 0; if (this.projectilePool.length < this.cap) this.projectilePool.push(projectile); }
  private chain(from: CombatPoint, enemies: CombatPoint[], hits: Set<number>, hitIds: number[], limit: number): void {
    const radius = Number(CATALOG['weapon.chain-spark'].params.jumpRadiusPx);
    let current = from; for (let i = 0; i < limit; i++) { const next = enemies.filter(e => e.active && !hitIds.includes(e.id) && Math.hypot(e.x-current.x,e.y-current.y)<radius).sort((a,b)=>Math.hypot(a.x-current.x,a.y-current.y)-Math.hypot(b.x-current.x,b.y-current.y)||a.id-b.id)[0]; if (!next) break; hitIds.push(next.id); hits.add(next.id); current = next; }
  }
}
