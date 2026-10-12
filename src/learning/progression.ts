import defaults from '../../default-config.json';
import type { Inventory } from './records';

export type Loadout = {
  hull: 'scout' | 'comet' | 'titan'; wings: 'classic' | 'swept'; trail: 'mint' | 'gold' | 'flare';
  paint: 'silver' | 'sunrise'; weapon: 'pulse' | 'twin' | 'prism'; decal: 'none' | 'star'; map: 'starfield' | 'ice' | 'magma';
  power?: 'nova' | 'shield' | 'slow' | 'magnet';
};
export type LoadoutSlot = keyof Loadout;
export const progressionVersion = 4;
const thresholds = defaults.progression.unlockThresholds;
const salvageThresholds = defaults.progression.salvageThresholds;
type EquipmentItem<K extends LoadoutSlot> = { id: NonNullable<Loadout[K]>; name: string; stars: number; salvage: number };
export const equipment: { [K in LoadoutSlot]-?: EquipmentItem<K>[] } = {
  hull: [{ id: 'scout', name: 'Scout', stars: 0, salvage: 0 }, { id: 'comet', name: 'Comet', stars: 0, salvage: salvageThresholds.comet }, { id: 'titan', name: 'Titan', stars: 0, salvage: salvageThresholds.titan }],
  wings: [{ id: 'classic', name: 'Classic wings', stars: 0, salvage: 0 }, { id: 'swept', name: 'Swept wings', stars: 0, salvage: salvageThresholds.swept }],
  trail: [{ id: 'mint', name: 'Mint trail', stars: 0, salvage: 0 }, { id: 'gold', name: 'Gold trail', stars: 0, salvage: salvageThresholds.gold }, { id: 'flare', name: 'Large decorative exhaust', stars: 0, salvage: salvageThresholds.flare }],
  paint: [{ id: 'silver', name: 'Silver paint', stars: 0, salvage: 0 }, { id: 'sunrise', name: 'Sunrise paint', stars: 0, salvage: salvageThresholds.sunrise }],
  weapon: [{ id: 'pulse', name: 'Pulse blaster', stars: 0, salvage: 0 }, { id: 'twin', name: 'Twin cannon', stars: thresholds[0], salvage: 0 }, { id: 'prism', name: 'Prism beam', stars: thresholds[3], salvage: 0 }],
  decal: [{ id: 'none', name: 'No decal', stars: 0, salvage: 0 }, { id: 'star', name: 'Star cockpit decal', stars: 0, salvage: salvageThresholds.star }],
  map: [{ id: 'starfield', name: 'Starfield', stars: 0, salvage: 0 }, { id: 'ice', name: 'Ice Ring', stars: thresholds[1], salvage: 0 }, { id: 'magma', name: 'Magma Station', stars: thresholds[5], salvage: 0 }],
  power: [{ id: 'nova', name: 'Nova burst', stars: 0, salvage: 0 }, { id: 'shield', name: 'Shield bubble', stars: thresholds[2], salvage: 0 }, { id: 'slow', name: 'Slow field', stars: thresholds[4], salvage: 0 }, { id: 'magnet', name: 'Pickup magnet', stars: thresholds[6], salvage: 0 }],
};
export const rewards = [
  { stars: thresholds[0], name: 'Twin cannon', icon: 'Ⅱ', parts: ['weapon:twin'] },
  { stars: thresholds[1], name: 'Ice Ring', icon: '❄', parts: ['map:ice'] },
  { stars: thresholds[2], name: 'Shield bubble', icon: '⬡', parts: ['power:shield'] },
  { stars: thresholds[3], name: 'Prism beam', icon: '✧', parts: ['weapon:prism'] },
  { stars: thresholds[4], name: 'Slow field', icon: '◉', parts: ['power:slow'] },
  { stars: thresholds[5], name: 'Magma Station', icon: '♨', parts: ['map:magma'] },
  { stars: thresholds[6], name: 'Pickup magnet', icon: '⊛', parts: ['power:magnet'] },
];

const legacyThresholds: Record<LoadoutSlot, Record<string, number>> = {
  hull: { scout: 0, comet: 45, titan: 100 }, wings: { classic: 0, swept: 30 },
  trail: { mint: 0, gold: 5, flare: 100 }, paint: { silver: 0, sunrise: 5 },
  weapon: { pulse: 0, twin: 12, prism: 75 }, decal: { none: 0, star: 30 },
  map: { starfield: 0, ice: 20, magma: 60 }, power: { nova: 0, shield: 0, slow: 0, magnet: 0 },
};
const versionTwoThresholds: typeof legacyThresholds = {
  hull: { scout: 0, comet: 60, titan: 160 }, wings: { classic: 0, swept: 40 },
  trail: { mint: 0, gold: 5, flare: 160 }, paint: { silver: 0, sunrise: 5 },
  weapon: { pulse: 0, twin: 15, prism: 120 }, decal: { none: 0, star: 40 },
  map: { starfield: 0, ice: 90, magma: 160 }, power: { nova: 0, shield: 25, slow: 70, magnet: 110 },
};
export function legacyOwnedParts(stars: number, version = 1): string[] {
  const catalog = version === 3 ? { ...versionTwoThresholds,
    hull: { scout: 0 }, wings: { classic: 0 }, trail: { mint: 0 }, paint: { silver: 0 }, decal: { none: 0 },
    weapon: { pulse: 0, twin: 5, prism: 40 }, map: { starfield: 0, ice: 15, magma: 60 }, power: { nova: 0, shield: 25, slow: 80, magnet: 110 } }
    : version === 2 ? versionTwoThresholds : legacyThresholds;
  return (Object.keys(catalog) as LoadoutSlot[]).flatMap(slot =>
    Object.entries(catalog[slot]).filter(([, threshold]) => threshold <= stars).map(([id]) => `${slot}:${id}`));
}
export function legacyCosmetics(stars: number, ownedParts: string[] = []): string[] {
  const cosmetics = new Set(['hull:comet', 'hull:titan', 'wings:swept', 'trail:gold', 'trail:flare', 'paint:sunrise', 'decal:star']);
  return legacyOwnedParts(stars).concat(ownedParts).filter(part => cosmetics.has(part));
}
export function isCosmeticSlot(slot: LoadoutSlot): boolean { return ['hull', 'wings', 'trail', 'paint', 'decal'].includes(slot); }
export function normalizeInventory(stored: Inventory): Inventory {
  if ((stored.progressionVersion ?? 1) > progressionVersion) throw new Error('This save needs a newer version of WordShip.');
  const prior = stored.progressionVersion === progressionVersion ? stored.ownedParts ?? []
    : [...(stored.ownedParts ?? []), ...legacyOwnedParts(stored.lifetimeStars, stored.progressionVersion ?? 1)];
  const cosmetic = (part: string) => isCosmeticSlot(part.split(':')[0] as LoadoutSlot);
  return { ...stored, progressionVersion, salvage: stored.salvage ?? 0,
    ownedParts: [...new Set([...prior.filter(part => !cosmetic(part)), ...rewards.filter(reward => reward.stars <= stored.lifetimeStars).flatMap(reward => reward.parts)])],
    ownedCosmetics: [...new Set([...(stored.ownedCosmetics ?? []), ...prior.filter(cosmetic), ...cosmeticRewards(stored.salvage ?? 0).flatMap(reward => reward.parts)])] };
}
export function isPartUnlocked(slot: LoadoutSlot, id: string, stars: number, ownedParts: string[] = [], salvage = 0, ownedCosmetics: string[] = []): boolean {
  const item = equipment[slot].find(option => option.id === id);
  return Boolean(item && (ownedParts.includes(`${slot}:${id}`) || (isCosmeticSlot(slot)
    ? item.salvage <= salvage || ownedCosmetics.includes(`${slot}:${id}`) : item.stars <= stars)));
}

// Old saves already showed a gold engine at five stars. Retain that appearance
// until a pilot explicitly chooses an outfit; saved equipment never auto-upgrades.
export function resolveLoadout(saved: Partial<Loadout> | undefined, stars: number, ownedParts: string[] = [], salvage = 0, ownedCosmetics: string[] = []): Loadout {
  const fallback: Loadout = { hull: 'scout', wings: 'classic', trail: isPartUnlocked('trail', 'gold', stars, ownedParts, salvage, ownedCosmetics) ? 'gold' : 'mint',
    paint: 'silver', weapon: 'pulse', decal: 'none', map: 'starfield', power: 'nova' };
  return Object.fromEntries((Object.keys(equipment) as LoadoutSlot[]).map(slot => [slot,
    equipment[slot].find(item => item.id === saved?.[slot] && isPartUnlocked(slot, item.id, stars, ownedParts, salvage, ownedCosmetics))?.id ?? fallback[slot],
  ])) as Loadout;
}

export function validateLoadout(candidate: Loadout, stars: number, ownedParts: string[] = [], salvage = 0, ownedCosmetics: string[] = []): void {
  if ((Object.keys(equipment) as LoadoutSlot[]).some(slot =>
    !(slot === 'power' && candidate.power === undefined) && !equipment[slot].some(item => item.id === candidate[slot] && isPartUnlocked(slot, item.id, stars, ownedParts, salvage, ownedCosmetics)))) {
    throw new Error('That part is not unlocked yet. Keep your current ship and try again.');
  }
}

export function nextReward(stars: number, ownedParts: string[] = []) { return rewards.find(reward => reward.stars > stars && reward.parts.some(part => !ownedParts.includes(part))); }
export function earnedRewards(before: number, after: number, ownedParts: string[] = []) {
  return rewards.filter(reward => reward.stars > before && reward.stars <= after && reward.parts.some(part => !ownedParts.includes(part)));
}
export const cosmeticRewards = (salvage: number, owned: string[] = []) => (Object.keys(equipment) as LoadoutSlot[])
  .flatMap(slot => equipment[slot].filter(item => isCosmeticSlot(slot) && item.salvage > 0 && item.salvage <= salvage && !owned.includes(`${slot}:${item.id}`))
    .map(item => ({ salvage: item.salvage, name: item.name, parts: [`${slot}:${item.id}`] })));
export const nextCosmetic = (salvage: number, owned: string[] = []) => (Object.keys(equipment) as LoadoutSlot[])
  .flatMap(slot => equipment[slot].filter(item => isCosmeticSlot(slot) && item.salvage > salvage && !owned.includes(`${slot}:${item.id}`))
    .map(item => ({ salvage: item.salvage, name: item.name, slot, id: item.id })))
  .sort((a, b) => a.salvage - b.salvage)[0];
export function shipArt(loadout: Loadout): string {
  return `/assets/art/ships/${loadout.hull}-${loadout.wings}-${loadout.paint}-${loadout.decal}-${loadout.weapon}.svg`;
}
export function shipName(loadout: Loadout): string { return equipment.hull.find(item => item.id === loadout.hull)!.name; }
export function mapName(loadout: Loadout): string { return equipment.map.find(item => item.id === loadout.map)!.name; }
