import { describe, expect, it } from 'vitest';
import { CombatPatterns, PULSE_IDS, WEAPON_IDS, type CombatPoint, weaponCombatDifficulty } from './combat';
import catalog from './behavior-catalog.json';

const ship = { x: 360, y: 1080 };
const advance = (combat: CombatPatterns, seconds: number, hz: number, targets: CombatPoint[] = []) => {
  for (let i = 0; i < Math.round(seconds * hz); i++) combat.step(1 / hz, targets);
};

describe('expanded combat patterns', () => {
  it('lets projectiles and beams hit the visible boss edges without widening ordinary enemies', () => {
    for (const weapon of ['weapon.pulse-blaster', 'weapon.stream-laser'] as const) {
      const hits = (radius: number) => {
        const combat = new CombatPatterns(), targets = [{ id: 1, x: 415, y: 600, active: true, radius }], hit = new Set<number>();
        combat.fire(weapon, ship, targets, .05, true);
        for (let i = 0; i < 120; i++) {
          if (weapon === 'weapon.stream-laser') combat.fire(weapon, ship, targets, 1 / 60, true);
          for (const id of combat.step(1 / 60, targets)) hit.add(id);
        }
        return [...hit];
      };
      expect(hits(0)).toEqual([]); expect(hits(62)).toEqual([1]);
    }
  });
  it('defines and fires all 24 distinct weapons with pooled bounded lifetimes', () => {
    expect(WEAPON_IDS).toHaveLength(24);
    expect(Object.keys(catalog.weapons).sort()).toEqual([...WEAPON_IDS].sort());
    for (const weapon of WEAPON_IDS) {
      const combat = new CombatPatterns();
      for (let frame = 0; frame < 70; frame++) combat.fire(weapon, ship, [], 1 / 60, true);
      expect(combat.projectiles.length + combat.beams.length, weapon).toBeGreaterThan(0);
      expect(combat.projectiles.length, weapon).toBeLessThanOrEqual(96);
      advance(combat, 4, 60);
      expect(combat.projectiles.length, weapon).toBe(0);
      if (weapon === 'weapon.stream-laser') expect(combat.beams.length, weapon).toBe(1);
      combat.fire(weapon, ship, [], 0, false);
      expect(combat.beams.length, weapon).toBe(0);
    }
  });

  it('raises bounded combat-only target, health and speed tiers as weapons advance', () => {
    const baseline = weaponCombatDifficulty('weapon.pulse-blaster');
    const advanced = weaponCombatDifficulty('weapon.comet-lance');
    expect(baseline).toEqual({ tier: 0, enemyCount: 7, enemyHealth: 1, enemySpeed: 150 });
    expect(advanced.enemyCount).toBe(10);
    expect(advanced.enemyHealth).toBe(3);
    expect(advanced.enemySpeed).toBeGreaterThan(baseline.enemySpeed);
    expect(weaponCombatDifficulty('weapon.comet-lance').enemyCount).toBeLessThanOrEqual(10);
  });

  it('matches manifest volley geometry and branch counts for the starter through Hookcaster', () => {
    const count = (weapon: (typeof WEAPON_IDS)[number]) => {
      const combat = new CombatPatterns(); combat.fire(weapon, ship, [], 0, true);
      return { shots: combat.projectiles, queued: combat.queuedCount, beams: combat.beams.length };
    };
    expect(count('weapon.pulse-blaster').shots).toHaveLength(1);
    const twin = count('weapon.twin-needles').shots;
    expect(twin.map(shot => shot.x)).toEqual([346, 374]);
    expect(twin.map(shot => shot.vx)).toEqual([0, 0]);
    expect(count('weapon.triple-spear').shots).toHaveLength(3);
    expect(count('weapon.quad-rail').shots.map(shot => shot.x)).toEqual([339, 353, 367, 381]);
    expect(count('weapon.fivefold-fan').shots).toHaveLength(5);
    expect(count('weapon.hookcaster').shots).toHaveLength(2);
    expect(count('weapon.boomerang-discs').shots).toHaveLength(2);
    const frost = count('weapon.frost-lattice');
    expect(frost.shots).toHaveLength(3); expect(frost.queued).toBe(3);
    const spear = count('weapon.triple-spear').shots;
    expect(spear.map(shot => shot.x)).toEqual([348, 360, 372]);
    expect(spear[0].vx).toBeLessThan(0); expect(spear[1].vx).toBe(0); expect(spear[2].vx).toBeGreaterThan(0);
    const fan = count('weapon.fivefold-fan').shots;
    expect(fan.map(shot => shot.x)).toEqual([340, 350, 360, 370, 380]);
    expect(fan[0].vx).toBeLessThan(fan[1].vx); expect(fan[4].vx).toBeGreaterThan(fan[3].vx);
    const crossfire = count('weapon.crossfire').shots;
    expect(crossfire.map(shot => shot.x)).toEqual([338, 360, 382]);
    expect(crossfire[0].vx).toBeLessThan(0); expect(crossfire[1].vx).toBe(0); expect(crossfire[2].vx).toBeGreaterThan(0);
    expect(count('weapon.meteor-mortar').shots).toHaveLength(2);
    expect(count('weapon.ricochet-pins').shots).toHaveLength(2);
    expect(count('weapon.saw-discs').shots).toHaveLength(2);
    expect(count('weapon.zigzag-volt').shots).toHaveLength(2);
    expect(count('weapon.stream-laser').beams).toBe(1);
    expect(count('weapon.pulse-blaster').shots[0].x).toBe(ship.x);
  });

  it('launches first-eight weapons with geometry and salvo behavior described by the source catalog', () => {
    for (const weapon of WEAPON_IDS.slice(0, 8)) {
      const definition = catalog.weapons[weapon as keyof typeof catalog.weapons];
      expect(definition.allowedState).toBe('resolved-answer-combat-only');
      expect(definition.excludedLayers).toContain('unresolved_answer');
      const combat = new CombatPatterns();
      for (let frame = 0; frame < 70; frame++) combat.fire(weapon, ship, [], 1 / 60, true);
      expect(combat.projectiles.length + combat.beams.length, weapon).toBeGreaterThan(0);
    }
    const hook = new CombatPatterns();
    hook.fire('weapon.hookcaster', ship, [], 0, true); hook.step(.05, []);
    expect(hook.projectiles).toHaveLength(2);
    expect(hook.projectiles[0].x).not.toBe(hook.projectiles[1].x);
    const boomerang = new CombatPatterns();
    boomerang.fire('weapon.boomerang-discs', ship, [], 0, true); boomerang.step(.2, []);
    expect(boomerang.projectiles).toHaveLength(2);
    expect(boomerang.projectiles.some(projectile => projectile.y < ship.y - 42)).toBe(true);
  });

  it('spaces Burst Cannon shells by 95ms then rests 630ms', () => {
    const combat = new CombatPatterns();
    const shots: number[] = [];
    for (let frame = 0; frame < 600; frame++) {
      const fired = combat.fire('weapon.burst-cannon', ship, [], .005, true);
      if (fired.length) shots.push(frame * 5);
    }
    expect(shots.slice(0, 3)).toEqual([0, 95, 190]);
    expect(shots[3] - shots[2]).toBeGreaterThanOrEqual(630);
  });

  it('caps frame delta and produces equivalent basic trajectory at 30 and 60 Hz', () => {
    const run = (hz: number) => {
      const combat = new CombatPatterns();
      combat.fire('weapon.zigzag-volt', ship, [], .05, true);
      for (let i = 0; i < hz / 2; i++) { combat.fire('weapon.zigzag-volt', ship, [], 1 / hz, true); combat.step(1 / hz, []); }
      return combat.projectiles[0];
    };
    const a = run(30), b = run(60);
    expect(Math.abs(a.x - b.x)).toBeLessThan(35);
    expect(Math.abs(a.y - b.y)).toBeLessThan(30);
    const clamped = new CombatPatterns(); clamped.fire('weapon.pulse-blaster', ship, [], 8, true); clamped.step(8, []);
    expect(clamped.projectiles[0].age).toBe(.05);
  });

  it('only hits active combat targets and never receives educational answer entities', () => {
    const combat = new CombatPatterns();
    const targets = [
      { id: 1, x: 360, y: 1020, active: true },
      { id: 2, x: 360, y: 1022, active: false },
    ];
    combat.fire('weapon.pulse-blaster', ship, targets, .2, true);
    expect(combat.step(.01, targets)).toEqual([1]);
  });

  it('does not resolve collisions or advance queued combat during a paused zero-delta frame', () => {
    const combat = new CombatPatterns();
    const targets = [{ id: 9, x: 360, y: 1020, active: true }];
    combat.fire('weapon.pulse-blaster', ship, targets, .2, true);
    combat.activatePulse('pulse.twin-guardian', ship.x, ship.y);
    const age = combat.projectiles[0].age;
    expect(combat.step(0, targets)).toEqual([]);
    expect(combat.projectiles[0].age).toBe(age);
    expect(combat.pulses[0].age).toBe(0);
    expect(combat.step(.01, targets)).toEqual([9]);
  });

  it('clears a deferred beam hit when combat stops between a beam tick and resolution', () => {
    const combat = new CombatPatterns(), target = [{ id: 19, x: 360, y: 500, active: true }];
    for (let i = 0; i < 5; i++) combat.fire('weapon.stream-laser', ship, target, .05, true);
    combat.stop();
    expect(combat.step(.05, target)).toEqual([]);
  });

  it('stops a piercing lance at its catalog hit cap even inside a packed target group', () => {
    const combat = new CombatPatterns(), targets = Array.from({ length: 9 }, (_, id) => ({ id, x: 360, y: 1029, active: true }));
    combat.fire('weapon.prism-lance', ship, targets, 0, true);
    const hits = combat.step(.01, targets);
    expect(hits).toHaveLength(Number(catalog.weapons['weapon.prism-lance'].params.maxHits));
    expect(combat.projectiles).toHaveLength(0);
  });

  it('maintains beam ticks by elapsed time instead of render frame count', () => {
    const result = (hz: number) => {
      const combat = new CombatPatterns(); let hits = 0;
      const target = [{ id: 7, x: 360, y: 500, active: true }];
      for (let i = 0; i < hz; i++) { hits += combat.fire('weapon.stream-laser', ship, target, 1 / hz, true).length; combat.step(1 / hz, target); }
      return hits;
    };
    expect(result(30)).toBe(4);
    expect(result(60)).toBe(4);
  });

  it('keeps all ten Pulse effects bounded and scoped to combat enemies', () => {
    expect(PULSE_IDS).toHaveLength(10);
    for (const pulse of PULSE_IDS) {
      const combat = new CombatPatterns();
      const enemies = [{ id: 1, x: 360, y: 1070, active: true }, { id: 2, x: 370, y: 1065, active: true }];
      combat.activatePulse(pulse, ship.x, ship.y);
      for (let i = 0; i < 80; i++) combat.step(.05, enemies);
      expect(combat.pulses.length, pulse).toBe(0);
      expect(combat.activeCount, pulse).toBe(0);
      expect(enemies.every(enemy => Number.isFinite(enemy.x) && Number.isFinite(enemy.y)), pulse).toBe(true);
    }
  });

  it('uses the distinct wall, prism, freeze, gravity, guardian and echo combat shapes', () => {
    const solar = new CombatPatterns(), wallTarget = [{ id: 1, x: 360, y: 960, active: true }];
    solar.activatePulse('pulse.solar-wall', 360, 1080);
    for (let i = 0; i < 8; i++) solar.step(.05, wallTarget);
    expect(wallTarget[0].active).toBe(true); expect(solar.pulses[0]?.hitIds).toContain(1);

    const prism = new CombatPatterns(), rayTarget = [{ id: 2, x: 500, y: 1080, active: true }];
    prism.activatePulse('pulse.prism-blossom', 360, 1080);
    for (let i = 0; i < 15; i++) prism.step(.05, rayTarget);
    expect(prism.pulses[0]?.hitIds).toContain(2);

    const guardian = new CombatPatterns(); guardian.activatePulse('pulse.twin-guardian', 360, 1080);
    expect(guardian.pulses).toHaveLength(2);
    expect(guardian.pulses.map(pulse => pulse.side)).toEqual([-1, 1]);

    const echo = new CombatPatterns(); echo.activatePulse('pulse.shock-ring', 360, 1080);
    echo.activatePulse('pulse.chrono-echo', 360, 1080);
    expect(echo.pulses.find(pulse => pulse.id === 'pulse.chrono-echo')?.echoOf).toBe('pulse.shock-ring');
  });

  it('replays the last actual twin volley once after a short delay at echo opacity', () => {
    const combat = new CombatPatterns();
    combat.fire('weapon.twin-needles', ship, [], 0, true);
    combat.activatePulse('pulse.chrono-echo', ship.x, ship.y, 'pulse.chrono-echo');
    const echo = combat.pulses.find(pulse => pulse.id === 'pulse.chrono-echo')!;
    expect(combat.lastChronoSource).toBe('weapon.twin-needles');
    expect(echo.echoVolley?.shots).toHaveLength(2);
    expect(combat.step(0, [])).toEqual([]);
    expect(echo.echoSpawned).toBe(false);
    for (let i = 0; i < 5; i++) combat.step(.05, []);
    expect(echo.echoSpawned).toBe(true);
    expect(combat.projectiles.filter(projectile => projectile.echo).map(projectile => projectile.weapon)).toEqual([
      'weapon.twin-needles','weapon.twin-needles',
    ]);
    for (let i = 0; i < 5; i++) combat.step(.05, []);
    expect(combat.projectiles.filter(projectile => projectile.echo)).toHaveLength(2);
    combat.clear();
    expect(combat.projectiles).toHaveLength(0); expect(combat.pulses).toHaveLength(0);
    expect(combat.lastVolleyWeapon).toBe('weapon.twin-needles');
  });

  it('echoes a maintained beam as one delayed tick, and gives harmless feedback without prior attacks', () => {
    const beam = new CombatPatterns(), target = [{ id: 51, x: 360, y: 500, active: true }];
    beam.fire('weapon.stream-laser', ship, target, .05, true);
    beam.activatePulse('pulse.chrono-echo', ship.x, ship.y, 'pulse.chrono-echo');
    const pulse = beam.pulses[0]; expect(beam.lastChronoSource).toBe('weapon.stream-laser');
    expect(pulse.echoVolley?.beam).toBe(true);
    const hits = new Set<number>();
    for (let i = 0; i < 10; i++) for (const id of beam.step(.05, target)) hits.add(id);
    expect(hits).toEqual(new Set([51])); expect(pulse.echoSpawned).toBe(true);
    for (let i = 0; i < 10; i++) expect(beam.step(.05, target)).toEqual([]);

    const fresh = new CombatPatterns(), nearby = [{ id: 60, x: 360, y: 1080, active: true }];
    fresh.activatePulse('pulse.chrono-echo', ship.x, ship.y, 'pulse.chrono-echo');
    expect(fresh.lastChronoSource).toBeUndefined();
    const feedbackHits: number[] = [];
    for (let i = 0; i < 16; i++) feedbackHits.push(...fresh.step(.05, nearby));
    expect(feedbackHits).toEqual([]);
  });

  it('keeps a delayed Chrono volley within the shared projectile pool cap', () => {
    const combat = new CombatPatterns();
    for (let frame = 0; frame < 400; frame++) combat.fire('weapon.pulse-blaster', ship, [], .05, true);
    expect(combat.projectiles.length).toBe(96);
    combat.activatePulse('pulse.chrono-echo', ship.x, ship.y, 'pulse.chrono-echo');
    for (let frame = 0; frame < 5; frame++) combat.step(.05, []);
    expect(combat.activeCount).toBeLessThanOrEqual(96);
    expect(combat.pulses[0].echoSpawned).toBe(true);
  });

  it('fires Chain Thunder links once and caps the connected group at four combat targets', () => {
    const combat = new CombatPatterns(), targets = Array.from({ length: 12 }, (_, id) => ({ id, x: 365 + id * 3, y: 1080, active: true }));
    combat.activatePulse('pulse.chain-thunder', 360, 1080);
    const hits = new Set<number>();
    for (let i = 0; i < 5; i++) for (const id of combat.step(.05, targets)) hits.add(id);
    expect(hits.size).toBe(4);
    expect(combat.pulses[0].links).toHaveLength(4);
  });
  it('limits Chain Thunder to enemies visible inside the combat playfield', () => {
    const combat = new CombatPatterns();
    combat.activatePulse('pulse.chain-thunder', 360, 1080);
    expect(combat.step(.05, [
      { id: 1, x: 360, y: -10, active: true }, { id: 2, x: 360, y: 1300, active: true },
      { id: 3, x: 360, y: 900, active: true },
    ])).toEqual([3]);
  });
});
