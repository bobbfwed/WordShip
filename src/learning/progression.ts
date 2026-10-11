import defaults from '../../default-config.json';

export type Loadout = {
  hull: 'scout' | 'comet'; wings: 'classic' | 'swept'; trail: 'mint' | 'gold';
  paint: 'silver' | 'sunrise'; weapon: 'pulse' | 'twin'; decal: 'none' | 'star'; map: 'starfield' | 'ice';
};
export type LoadoutSlot = keyof Loadout;
const thresholds = defaults.progression.unlockThresholds;
export const equipment: { [K in LoadoutSlot]: { id: Loadout[K]; name: string; stars: number }[] } = {
  hull: [{ id: 'scout', name: 'Scout', stars: 0 }, { id: 'comet', name: 'Comet', stars: thresholds[5] }],
  wings: [{ id: 'classic', name: 'Classic wings', stars: 0 }, { id: 'swept', name: 'Swept wings', stars: thresholds[4] }],
  trail: [{ id: 'mint', name: 'Mint trail', stars: 0 }, { id: 'gold', name: 'Gold trail', stars: thresholds[1] }],
  paint: [{ id: 'silver', name: 'Silver paint', stars: 0 }, { id: 'sunrise', name: 'Sunrise paint', stars: thresholds[1] }],
  weapon: [{ id: 'pulse', name: 'Pulse blaster', stars: 0 }, { id: 'twin', name: 'Twin cannon', stars: thresholds[2] }],
  decal: [{ id: 'none', name: 'No decal', stars: 0 }, { id: 'star', name: 'Star cockpit decal', stars: thresholds[4] }],
  map: [{ id: 'starfield', name: 'Starfield', stars: 0 }, { id: 'ice', name: 'Ice Ring', stars: thresholds[3] }],
};
export const rewards = [
  { stars: thresholds[1], name: 'Sunrise paint + gold trail', icon: '✦' },
  { stars: thresholds[2], name: 'Twin cannon', icon: 'Ⅱ' },
  { stars: thresholds[3], name: 'Ice Ring', icon: '❄' },
  { stars: thresholds[4], name: 'Swept wings + star decal', icon: '★' },
  { stars: thresholds[5], name: 'Comet hull', icon: '◆' },
];

// Old saves already showed a gold engine at five stars. Retain that appearance
// until a pilot explicitly chooses an outfit; saved equipment never auto-upgrades.
export function resolveLoadout(saved: Partial<Loadout> | undefined, stars: number): Loadout {
  const fallback: Loadout = { hull: 'scout', wings: 'classic', trail: stars >= thresholds[1] ? 'gold' : 'mint',
    paint: 'silver', weapon: 'pulse', decal: 'none', map: 'starfield' };
  return Object.fromEntries((Object.keys(equipment) as LoadoutSlot[]).map(slot => [slot,
    equipment[slot].find(item => item.id === saved?.[slot] && item.stars <= stars)?.id ?? fallback[slot],
  ])) as Loadout;
}

export function validateLoadout(candidate: Loadout, stars: number): void {
  if ((Object.keys(equipment) as LoadoutSlot[]).some(slot =>
    !equipment[slot].some(item => item.id === candidate[slot] && item.stars <= stars))) {
    throw new Error('That part is not unlocked yet. Keep your current ship and try again.');
  }
}

export function nextReward(stars: number) { return rewards.find(reward => reward.stars > stars); }
export function earnedRewards(before: number, after: number) {
  return rewards.filter(reward => reward.stars > before && reward.stars <= after);
}
export function shipArt(loadout: Loadout): string {
  return `/assets/art/ships/${loadout.hull}-${loadout.wings}-${loadout.paint}-${loadout.decal}-${loadout.weapon}.svg`;
}
export function shipName(loadout: Loadout): string { return loadout.hull === 'comet' ? 'Comet' : 'Scout'; }
export function mapName(loadout: Loadout): string { return loadout.map === 'ice' ? 'Ice Ring' : 'Starfield'; }
