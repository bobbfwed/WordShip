import type Phaser from 'phaser';
import { canonicalItemId } from '../learning/progression';

export type MapLayer = 'far' | 'mid' | 'near';
export const MAP_IDS = ['map.starfield','map.ice-ring','map.magma-station','map.nebula-garden','map.neon-megacity',
  'map.derelict-fleet','map.asteroid-quarry','map.coral-moon','map.prism-rift','map.thunder-belt','map.clockwork-orbit',
  'map.event-horizon','map.rainbow-reactor','map.solar-crown'] as const;

export function mapId(value: string): string { return canonicalItemId('map', value); }
export function mapSlug(value: string): string { return mapId(value).replace(/^map\./, ''); }
export function mapLayerPath(value: string, layer: MapLayer): string { return `/assets/expansion/maps/${mapSlug(value)}/${layer}.png`; }
export function parallaxRates(reduced: boolean): number[] { const scale = reduced ? .4 : 1; return [7, 18, 36].map(rate => rate * scale); }
export function loadMapLayers(scene: Phaser.Scene, value: string, prefix = 'map'): void {
  for (const layer of ['far','mid','near'] as const) scene.load.image(`${prefix}-${layer}`, mapLayerPath(value, layer));
}
export function createMapLayers(scene: Phaser.Scene, prefix = 'map', depth = -3): Phaser.GameObjects.TileSprite[] {
  return (['far','mid','near'] as const).map((layer, index) => scene.add.tileSprite(0, 0, 720, 1280, `${prefix}-${layer}`)
    .setOrigin(0).setDepth(depth + index).setAlpha([.55,.7,.85][index]).setTileScale(2.82 - index * .15));
}

/** Distinct combat-only formations, all launched above the visible playfield. */
export function formationPoint(value: string, index: number, count: number): { x: number; y: number } {
  const map = mapSlug(value), lane = index % 5, row = Math.floor(index / 5), n = Math.max(1,count);
  let x = 70 + lane * 145, y = -100 - row * 150;
  switch (map) {
    case 'ice-ring': x = 360 + Math.sin(index * .82) * 245; break;
    case 'magma-station': x = index % 2 ? 110 + row * 125 : 610 - row * 125; break;
    case 'nebula-garden': x = 360 + Math.cos(index * Math.PI * 2 / n) * 220; y -= Math.sin(index * Math.PI * 2 / n) * 70; break;
    case 'neon-megacity': x = [100,620,235,485,360][index % 5]; break;
    case 'derelict-fleet': x = 55 + ((index * 197) % 610); break;
    case 'asteroid-quarry': x = 150 + ((index % 3) * 205) + ((row % 2) * 35); break;
    case 'coral-moon': x = 360 + Math.sin(index * 1.1) * 260; break;
    case 'prism-rift': x = index % 2 ? 115 + row * 110 : 605 - row * 110; break;
    case 'thunder-belt': x = [95,250,425,590,340][(index + row) % 5]; break;
    case 'clockwork-orbit': { const angle = index / n * Math.PI * 2; x = 360 + Math.cos(angle) * 240; y -= Math.sin(angle) * 70; break; }
    case 'event-horizon': { const angle = index / n * Math.PI * 2; x = 360 + Math.cos(angle) * 175; y -= Math.sin(angle) * 110; break; }
    case 'rainbow-reactor': x = ((index + row) % 2) ? 100 + row * 125 : 620 - row * 125; break;
    case 'solar-crown': x = 360 + Math.cos(index * Math.PI / 5) * 290; break;
  }
  return { x: Math.max(45, Math.min(675,x)), y };
}

/** Low contrast map signature marks in the HUD-free flight region. */
export function drawScenery(world: Phaser.GameObjects.Graphics, value: string, time: number, reduced: boolean, combat = false): void {
  if (!combat) return;
  const map = mapSlug(value), shimmer = reduced ? .25 : .48;
  if (map === 'magma-station') {
    const opening = 360 + Math.sin(time * 1.5) * 150;
    world.lineStyle(4,0xf5c67b,shimmer).strokeRect(0,640,opening-110,16).strokeRect(opening+110,640,720-opening-110,16);
  } else if (map === 'thunder-belt') {
    const x = 80 + (Math.sin(time * .8) * .5 + .5) * 560;
    world.lineStyle(3,0xffd36b,shimmer).lineBetween(x,0,x,620);
  } else if (map === 'prism-rift') {
    const x = 90 + (time * 170 % 540);
    world.lineStyle(3,0x8bdcff,shimmer).strokeRect(x,80,42,440);
  } else if (map === 'neon-megacity') {
    const y = (time * 230) % 850;
    world.lineStyle(3,0x54d8ff,shimmer).strokeRect(45,y,630,18);
  } else if (map === 'asteroid-quarry') {
    const x = 90 + (time * 110 % 540), y = 180 + (time * 170 % 650);
    world.lineStyle(3,0xd0a778,shimmer).strokeCircle(x,y,27);
  }
}
