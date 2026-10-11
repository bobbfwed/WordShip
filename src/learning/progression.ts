import defaults from '../../default-config.json';

export type Loadout = {
  hull: 'scout' | 'comet' | 'titan'; wings: 'classic' | 'swept'; trail: 'mint' | 'gold' | 'flare';
  paint: 'silver' | 'sunrise'; weapon: 'pulse' | 'twin' | 'prism'; decal: 'none' | 'star'; map: 'starfield' | 'ice' | 'magma';
  power?: 'nova' | 'shield' | 'slow' | 'magnet';
};
export type LoadoutSlot = keyof Loadout;
export const progressionVersion = 2;
const thresholds = defaults.progression.unlockThresholds;
export const equipment: { [K in LoadoutSlot]-?: { id: NonNullable<Loadout[K]>; name: string; stars: number }[] } = {
  hull: [{ id: 'scout', name: 'Scout', stars: 0 }, { id: 'comet', name: 'Comet', stars: thresholds[5] }, { id: 'titan', name: 'Titan', stars: thresholds[8] }],
  wings: [{ id: 'classic', name: 'Classic wings', stars: 0 }, { id: 'swept', name: 'Swept wings', stars: thresholds[4] }],
  trail: [{ id: 'mint', name: 'Mint trail', stars: 0 }, { id: 'gold', name: 'Gold trail', stars: thresholds[1] }, { id: 'flare', name: 'Large decorative exhaust', stars: thresholds[8] }],
  paint: [{ id: 'silver', name: 'Silver paint', stars: 0 }, { id: 'sunrise', name: 'Sunrise paint', stars: thresholds[1] }],
  weapon: [{ id: 'pulse', name: 'Pulse blaster', stars: 0 }, { id: 'twin', name: 'Twin cannon', stars: thresholds[2] }, { id: 'prism', name: 'Prism beam', stars: thresholds[7] }],
  decal: [{ id: 'none', name: 'No decal', stars: 0 }, { id: 'star', name: 'Star cockpit decal', stars: thresholds[4] }],
  map: [{ id: 'starfield', name: 'Starfield', stars: 0 }, { id: 'ice', name: 'Ice Ring', stars: 90 }, { id: 'magma', name: 'Magma Station', stars: 160 }],
  power: [{ id: 'nova', name: 'Nova burst', stars: 0 }, { id: 'shield', name: 'Shield bubble', stars: 25 }, { id: 'slow', name: 'Slow field', stars: 70 }, { id: 'magnet', name: 'Pickup magnet', stars: 110 }],
};
export const rewards = [
  { stars: thresholds[1], name: 'Sunrise paint + gold trail', icon: '✦', parts: ['paint:sunrise', 'trail:gold'] },
  { stars: thresholds[2], name: 'Twin cannon', icon: 'Ⅱ', parts: ['weapon:twin'] },
  { stars: 25, name: 'Shield bubble', icon: '⬡', parts: ['power:shield'] },
  { stars: thresholds[4], name: 'Swept wings + star decal', icon: '★', parts: ['wings:swept', 'decal:star'] },
  { stars: thresholds[5], name: 'Comet hull', icon: '◆', parts: ['hull:comet'] },
  { stars: 70, name: 'Slow field', icon: '◉', parts: ['power:slow'] },
  { stars: 90, name: 'Ice Ring', icon: '❄', parts: ['map:ice'] },
  { stars: 110, name: 'Pickup magnet', icon: '⊛', parts: ['power:magnet'] },
  { stars: thresholds[7], name: 'Prism beam', icon: '✧', parts: ['weapon:prism'] },
  { stars: thresholds[8], name: 'Titan + large exhaust', icon: '▣', parts: ['hull:titan', 'trail:flare'] },
  { stars: 160, name: 'Magma Station', icon: '♨', parts: ['map:magma'] },
];

const legacyThresholds: Record<LoadoutSlot, Record<string, number>> = {
  hull: { scout: 0, comet: 45, titan: 100 }, wings: { classic: 0, swept: 30 },
  trail: { mint: 0, gold: 5, flare: 100 }, paint: { silver: 0, sunrise: 5 },
  weapon: { pulse: 0, twin: 12, prism: 75 }, decal: { none: 0, star: 30 },
  map: { starfield: 0, ice: 20, magma: 60 }, power: { nova: 0, shield: 0, slow: 0, magnet: 0 },
};
export function legacyOwnedParts(stars: number): string[] {
  return (Object.keys(legacyThresholds) as LoadoutSlot[]).flatMap(slot =>
    Object.entries(legacyThresholds[slot]).filter(([, threshold]) => threshold <= stars).map(([id]) => `${slot}:${id}`));
}
export function isPartUnlocked(slot: LoadoutSlot, id: string, stars: number, ownedParts: string[] = []): boolean {
  const item = equipment[slot].find(option => option.id === id);
  return Boolean(item && (item.stars <= stars || ownedParts.includes(`${slot}:${id}`)));
}

// Old saves already showed a gold engine at five stars. Retain that appearance
// until a pilot explicitly chooses an outfit; saved equipment never auto-upgrades.
export function resolveLoadout(saved: Partial<Loadout> | undefined, stars: number, ownedParts: string[] = []): Loadout {
  const fallback: Loadout = { hull: 'scout', wings: 'classic', trail: isPartUnlocked('trail', 'gold', stars, ownedParts) ? 'gold' : 'mint',
    paint: 'silver', weapon: 'pulse', decal: 'none', map: 'starfield', power: 'nova' };
  return Object.fromEntries((Object.keys(equipment) as LoadoutSlot[]).map(slot => [slot,
    equipment[slot].find(item => item.id === saved?.[slot] && isPartUnlocked(slot, item.id, stars, ownedParts))?.id ?? fallback[slot],
  ])) as Loadout;
}

export function validateLoadout(candidate: Loadout, stars: number, ownedParts: string[] = []): void {
  if ((Object.keys(equipment) as LoadoutSlot[]).some(slot =>
    !(slot === 'power' && candidate.power === undefined) && !equipment[slot].some(item => item.id === candidate[slot] && isPartUnlocked(slot, item.id, stars, ownedParts)))) {
    throw new Error('That part is not unlocked yet. Keep your current ship and try again.');
  }
}

export function nextReward(stars: number, ownedParts: string[] = []) { return rewards.find(reward => reward.stars > stars && reward.parts.some(part => !ownedParts.includes(part))); }
export function earnedRewards(before: number, after: number, ownedParts: string[] = []) {
  return rewards.filter(reward => reward.stars > before && reward.stars <= after && reward.parts.some(part => !ownedParts.includes(part)));
}
export function shipArt(loadout: Loadout): string {
  return `/assets/art/ships/${loadout.hull}-${loadout.wings}-${loadout.paint}-${loadout.decal}-${loadout.weapon}.svg`;
}
export function shipName(loadout: Loadout): string { return equipment.hull.find(item => item.id === loadout.hull)!.name; }
export function mapName(loadout: Loadout): string { return equipment.map.find(item => item.id === loadout.map)!.name; }
