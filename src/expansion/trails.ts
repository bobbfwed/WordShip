import trailCatalog from './behavior-catalog.json';
import { canonicalItemId } from '../learning/progression';

export type TrailId = `trail.${string}`;
export type TrailEmitterOptions = { maxParticles?: number; keyPrefix?: string; randomSeed?: number; reducedMotion?: boolean };
export type TrailEmitterHandle = { update: (dt: number, reducedMotion?: boolean) => void; destroy: () => void };
type TrailDefinition = { particleShape: string; particleTexture: string; nominalParticlesPerSecond: number; particleLifetimeMs: { min: number; max: number }; visualOnly: boolean };
const definitions = trailCatalog.trails as Record<TrailId, TrailDefinition>;
const safeDt = (value: number) => Math.max(0, Math.min(.05, Number.isFinite(value) ? value : 0));
const textureKey = (id: string, prefix: string) => `${prefix}:trail:${id}`;

/** Queue the selected trail's actual transparent pixel particle before the scene starts. */
export function queueTrailAsset(scene: Phaser.Scene, trail: string, keyPrefix = 'wordship'): TrailId {
  const id = canonicalItemId('trail', trail) as TrailId, definition = definitions[id];
  if (!definition || definition.visualOnly !== true) throw new Error(`Unknown or nonvisual engine trail: ${id}`);
  const key = textureKey(id, keyPrefix);
  if (!scene.textures.exists(key)) scene.load.image(key, `/assets/expansion/${definition.particleTexture.replace(/^assets\//, '')}`);
  return id;
}

/** A capped, visual-only emitter. It accepts the ship's live position and never creates colliders. */
export function createTrailEmitter(scene: Phaser.Scene, ship: { x: number; y: number; depth?: number }, trail: string,
  options: TrailEmitterOptions = {}): TrailEmitterHandle {
  const id = canonicalItemId('trail', trail) as TrailId, definition = definitions[id], prefix = options.keyPrefix ?? 'wordship';
  if (!definition || definition.visualOnly !== true) throw new Error(`Unknown or nonvisual engine trail: ${id}`);
  const key = textureKey(id, prefix);
  if (!scene.textures.exists(key)) throw new Error(`Trail texture was not queued before create: ${id}`);
  const maxParticles = Math.max(1, Math.min(64, options.maxParticles ?? 28));
  const particles: Array<{ image: Phaser.GameObjects.Image; age: number; life: number; vx: number; vy: number }> = [];
  for (let index = 0; index < maxParticles; index++) particles.push({ image: scene.add.image(0, 0, key).setVisible(false).setActive(false), age: 0, life: 1, vx: 0, vy: 0 });
  let accumulator = 0, sequence = 0, liveReduced = options.reducedMotion ?? false, destroyed = false;
  let seed = options.randomSeed ?? hashString(id);
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 0x100000000; };
  const emitRate = Math.max(1, Math.min(24, definition.nominalParticlesPerSecond));
  const lifeMin = Math.max(.1, definition.particleLifetimeMs.min / 1000), lifeMax = Math.max(lifeMin, definition.particleLifetimeMs.max / 1000);
  const reducedParticle = particles[0];

  function spawn(): void {
    const particle = particles.find(item => !item.image.visible) ?? particles.reduce((oldest, item) => item.age / item.life > oldest.age / oldest.life ? item : oldest);
    particle.age = 0; particle.life = lifeMin + random() * (lifeMax - lifeMin);
    const lateral = definition.particleShape === 'double' ? (sequence++ % 2 ? 9 : -9) : (random() - .5) * 24;
    const shapeSpeed = definition.particleShape === 'bubble' || definition.particleShape === 'snow' ? .76
      : definition.particleShape === 'ribbon' || definition.particleShape === 'aurora' ? .9
        : definition.particleShape === 'gear' ? .82 : 1;
    particle.vx = lateral * shapeSpeed;
    particle.vy = (64 + random() * 64) * shapeSpeed;
    particle.image.setPosition(ship.x + lateral * .15, ship.y + 42).setDepth((ship.depth ?? 0) - 1)
      .setAlpha(.82).setScale(.45 + random() * .22).setRotation(definition.particleShape === 'spark' || definition.particleShape === 'gear' ? random() * Math.PI : 0).setVisible(true).setActive(true);
  }
  function update(dt: number, reducedMotion = liveReduced): void {
    if (destroyed) return;
    liveReduced = reducedMotion;
    for (const particle of particles) {
      const image = particle.image;
      if (!image.visible) continue;
      if (liveReduced && particle !== reducedParticle) { image.setVisible(false).setActive(false); continue; }
      if (liveReduced) {
        image.setPosition(ship.x, ship.y + 43).setDepth((ship.depth ?? 0) - 1).setAlpha(.32).setScale(.42).setRotation(0);
        continue;
      }
      const step = safeDt(dt); particle.age += step;
      if (particle.age >= particle.life) { image.setVisible(false).setActive(false); continue; }
      image.x += particle.vx * step; image.y += particle.vy * step;
      image.setDepth((ship.depth ?? 0) - 1).setAlpha(.82 * (1 - particle.age / particle.life)).setScale(.62 - .28 * particle.age / particle.life);
    }
    if (liveReduced) {
      if (!reducedParticle.image.visible) { reducedParticle.age = 0; reducedParticle.life = Number.POSITIVE_INFINITY; reducedParticle.image.setPosition(ship.x, ship.y + 43).setDepth((ship.depth ?? 0) - 1).setAlpha(.32).setScale(.42).setVisible(true).setActive(true); }
      accumulator = 0; return;
    }
    if (reducedParticle.life === Number.POSITIVE_INFINITY) { reducedParticle.life = lifeMin; reducedParticle.age = 0; reducedParticle.image.setVisible(false).setActive(false); }
    accumulator += safeDt(dt);
    const interval = 1 / emitRate;
    while (accumulator >= interval) { accumulator -= interval; spawn(); }
  }
  function destroy(): void {
    if (destroyed) return; destroyed = true;
    for (const particle of particles) particle.image.destroy();
  }
  scene.sys.events.once('shutdown', destroy);
  return { update, destroy };
}
function hashString(value: string): number { let hash = 2166136261; for (let i = 0; i < value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619); return hash >>> 0; }
