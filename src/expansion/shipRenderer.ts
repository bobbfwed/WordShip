import type Phaser from 'phaser';
import manifest from './asset-manifest.json';
import catalog from './unlock-catalog.json';
import { canonicalItemId, type LoadoutSlot } from '../learning/progression';

export type ShipLook = {
  hull: string; wings: string; paint: string; paintAccent?: string; canopy?: string; nozzle?: string; trail?: string; decal?: string;
};
type AssetRecord = { id: string; category: string; path: string; sizePx?: number[]; layer?: string };
type PaletteRecord = { id: string; category: string; primary?: string; accent?: string; glass?: string };
const files = manifest.files as AssetRecord[];
const paletteRecords = (catalog.entities as PaletteRecord[]).filter(item => item.category === 'palette');
const palettes = new Map(paletteRecords.map(item => [item.id, item]));
const semantic = manifest.semanticPixelColors as Record<string, string>;
const titanSprite = '/assets/art/ships/titan-classic-silver-none-pulse.svg';
// Phaser's FilterMode.NEAREST enum value is 1; keep pixel art crisp after composition.
const nearestFilter = 1 as Phaser.Textures.FilterMode;
const canonical = (value: string, slot: LoadoutSlot) => canonicalItemId(slot, value);
const idFor = (category: string, value?: string, slot?: LoadoutSlot) => {
  if (!value) return undefined;
  const candidate = slot ? canonical(value, slot) : value;
  return files.find(file => file.category === category && file.id === candidate);
};

export function shipLayerAsset(id: string): string | undefined {
  return files.find(file => file.id === id && file.category !== 'map')?.path;
}
export function shipAssetUrl(id: string): string | undefined {
  const asset = shipLayerAsset(id);
  return asset ? `/assets/expansion/${asset.replace(/^assets\//, '')}` : undefined;
}

function imageFromUrl(url: string): Promise<HTMLImageElement> {
  const existing = loadedImages.get(url); if (existing) return existing;
  const request = new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image(); image.decoding = 'async'; image.onload = () => resolve(image); image.onerror = () => reject(new Error(`Could not load ship art: ${url}`)); image.src = url;
  });
  loadedImages.set(url, request); return request;
}
const loadedImages = new Map<string, Promise<HTMLImageElement>>();
const composed = new Map<string, Promise<HTMLCanvasElement>>();
const cacheLimit = 128;
const titanImage = () => imageFromUrl(titanSprite);

function shade(hex: string): string { return mix(hex, '#101c34', 0.5); }
function light(hex: string): string { return mix(hex, '#ffffff', 0.42); }
function mix(one: string, two: string, amount: number): string {
  const a = one.match(/[\da-f]{2}/gi)?.map(part => parseInt(part, 16)) ?? [78, 180, 249];
  const b = two.match(/[\da-f]{2}/gi)?.map(part => parseInt(part, 16)) ?? [16, 28, 52];
  return `#${a.map((value, index) => Math.round(value * (1 - amount) + b[index] * amount).toString(16).padStart(2, '0')).join('')}`;
}
function colorMap(look: ShipLook): Map<string, string> {
  const primary = palettes.get(canonical(look.paint, 'paint')) ?? palettes.get('palette.sky-pilot');
  const accent = palettes.get(canonical(look.paintAccent ?? look.paint, 'paintAccent')) ?? primary;
  const map = new Map(Object.entries(semantic).map(([role, color]) => [color.toLowerCase(), (
    role === 'main' ? primary?.primary ?? '#4eb4f9' : role === 'shade' ? shade(primary?.primary ?? '#4eb4f9') :
      role === 'highlight' ? light(primary?.primary ?? '#4eb4f9') : role === 'accent' || role === 'hot' ? accent?.accent ?? '#f7f2ff' :
        role === 'glass' ? primary?.glass ?? accent?.accent ?? '#9aebff' : color
  ).toLowerCase()]));
  const legacyPixels: Record<string, string> = { '#f9cd73': 'main', '#e89255': 'shade', '#ffe6a6': 'highlight', '#9a573f': 'shade', '#70e7e1': 'glass', '#247a96': 'glass' };
  for (const [source, role] of Object.entries(legacyPixels)) map.set(source, map.get(semantic[role].toLowerCase())!);
  return map;
}
function recolor(ctx: CanvasRenderingContext2D, width: number, height: number, look: ShipLook): void {
  const pixels = ctx.getImageData(0, 0, width, height), map = colorMap(look);
  for (let i = 0; i < pixels.data.length; i += 4) {
    if (pixels.data[i + 3] === 0) continue;
    const source = `#${[pixels.data[i], pixels.data[i + 1], pixels.data[i + 2]].map(value => value.toString(16).padStart(2, '0')).join('')}`;
    const replace = map.get(source); if (!replace) continue;
    const rgb = replace.slice(1).match(/.{2}/g)?.map(part => parseInt(part, 16)) ?? [];
    pixels.data[i] = rgb[0]; pixels.data[i + 1] = rgb[1]; pixels.data[i + 2] = rgb[2];
  }
  ctx.putImageData(pixels, 0, 0);
}
function shipLayers(look: ShipLook): Array<AssetRecord | 'legacy-titan' | undefined> {
  return [idFor('wing', look.wings, 'wings'), idFor('hull', look.hull, 'hull') ?? (canonical(look.hull, 'hull') === 'hull.titan' ? 'legacy-titan' : undefined),
    idFor('canopy', look.canopy ?? 'canopy.glass-drop'), idFor('nozzle', look.nozzle ?? 'nozzle.single-jet')];
}
function keyFor(look: ShipLook) { return JSON.stringify({ ...look, hull: canonical(look.hull, 'hull'), wings: canonical(look.wings, 'wings'), paint: canonical(look.paint, 'paint'), paintAccent: canonical(look.paintAccent ?? look.paint, 'paintAccent'), canopy: canonical(look.canopy ?? 'canopy.glass-drop', 'canopy'), nozzle: canonical(look.nozzle ?? 'nozzle.single-jet', 'nozzle'), decal: look.decal ?? 'decal.none' }); }
function cacheCanvas(key: string, canvas: Promise<HTMLCanvasElement>) {
  composed.set(key, canvas);
  if (composed.size > cacheLimit) composed.delete(composed.keys().next().value!);
  void canvas.catch(() => { if (composed.get(key) === canvas) composed.delete(key); });
  return canvas;
}
function drawTitan(ctx: CanvasRenderingContext2D, image: CanvasImageSource) {
  // Crop the old Titan body into a true hull layer; wing and cockpit layers remain independently selectable.
  ctx.drawImage(image, 10, 0, 12, 29, 27, 4, 42, 88);
}
function drawLegacyDecal(ctx: CanvasRenderingContext2D, look: ShipLook) {
  if (canonical(look.decal ?? 'decal.none', 'decal') !== 'decal.star') return;
  ctx.fillStyle = palettes.get(canonical(look.paintAccent ?? look.paint, 'paintAccent'))?.accent ?? '#fff2a6';
  const cx = 48, cy = 38, outer = 6, inner = 2.8;
  ctx.beginPath();
  for (let index = 0; index < 10; index++) { const angle = -Math.PI / 2 + index * Math.PI / 5, radius = index % 2 ? inner : outer; const x = cx + Math.cos(angle) * radius, y = cy + Math.sin(angle) * radius; index ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
  ctx.closePath(); ctx.fill();
}

export function composeShipCanvas(look: ShipLook): Promise<HTMLCanvasElement> {
  const key = keyFor(look), cached = composed.get(key); if (cached) return cached;
  const layers = shipLayers(look);
  const jobs = layers.map(layer => layer === 'legacy-titan' ? titanImage() : layer ? imageFromUrl(`/assets/expansion/${layer.path.replace(/^assets\//, '')}`) : Promise.reject(new Error(`Missing ship layer ${String(layer)}`)));
  return cacheCanvas(key, Promise.all(jobs).then(images => {
    const canvas = document.createElement('canvas'); canvas.width = 96; canvas.height = 96;
    const ctx = canvas.getContext('2d', { willReadFrequently: true }); if (!ctx) throw new Error('Could not create ship preview canvas.');
    ctx.imageSmoothingEnabled = false;
    layers.forEach((layer, index) => { const image = images[index]; if (layer === 'legacy-titan') drawTitan(ctx, image); else ctx.drawImage(image, 0, 0, 96, 96); });
    recolor(ctx, 96, 96, look); drawLegacyDecal(ctx, look); return canvas;
  }));
}

export function queueShipLayers(scene: Phaser.Scene, look: ShipLook, keyPrefix = 'wordship'): void {
  for (const layer of shipLayers(look)) {
    if (layer === 'legacy-titan') { if (!scene.textures.exists(`${keyPrefix}:hull.titan`)) scene.load.image(`${keyPrefix}:hull.titan`, titanSprite); }
    else if (layer && !scene.textures.exists(`${keyPrefix}:${layer.id}`)) scene.load.image(`${keyPrefix}:${layer.id}`, `/assets/expansion/${layer.path.replace(/^assets\//, '')}`);
  }
}

export function createShipContainer(scene: Phaser.Scene, x: number, y: number, look: ShipLook, keyPrefix = 'wordship'): Phaser.GameObjects.Container {
  const container = scene.add.container(x, y); container.setSize(96, 96); container.setData('hitbox', { width: 96, height: 96 });
  const key = keyFor(look), textureKey = `${keyPrefix}:composite:${hash(key)}`;
  if (!scene.textures.exists(textureKey)) {
    const texture = scene.textures.createCanvas(textureKey, 96, 96);
    if (texture) {
      const ctx = texture.getContext(); ctx.imageSmoothingEnabled = false;
      for (const layer of shipLayers(look)) {
        const id = layer === 'legacy-titan' ? 'hull.titan' : layer?.id;
        if (!id) throw new Error('Missing ship layer id.');
        const sourceKey = `${keyPrefix}:${id}`;
        if (!scene.textures.exists(sourceKey)) throw new Error(`Ship layer was not queued before create: ${id}`);
        const source = scene.textures.get(sourceKey).getSourceImage() as CanvasImageSource;
        if (layer === 'legacy-titan') drawTitan(ctx, source); else ctx.drawImage(source, 0, 0, 96, 96);
      }
      recolor(ctx, 96, 96, look); drawLegacyDecal(ctx, look); texture.refresh(); texture.setFilter(nearestFilter);
    }
  }
  if (!scene.textures.exists(textureKey)) throw new Error('Could not create modular ship texture.');
  container.add(scene.add.image(0, 0, textureKey).setOrigin(0.5).setDisplaySize(96, 96)); return container;
}

function hash(value: string): string { let result = 2166136261; for (let index = 0; index < value.length; index++) result = Math.imul(result ^ value.charCodeAt(index), 16777619); return (result >>> 0).toString(36); }



