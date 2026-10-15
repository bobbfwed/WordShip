import defaults from '../../default-config.json';
import { catalogById, catalogEntities, cosmeticUnlockIds, gameplayUnlockIds, starterItemIds, type CatalogCategory, type CatalogEntity, type CatalogTrack } from '../expansion/catalog';
import type { Inventory } from './records';

export type Loadout = {
  hull: string; wings: string; trail: string; paint: string; weapon: string; decal: string; map: string; power?: string;
  canopy?: string; nozzle?: string; paintAccent?: string;
};
export type LoadoutSlot = keyof Loadout;
export const progressionVersion = 5;
const thresholds = defaults.progression.unlockThresholds;
const salvageThresholds = defaults.progression.salvageThresholds;
export type UnlockRequirement = { track: CatalogTrack; ordinal: number; amount: number; available: boolean };

type OrdinalTuning = { baseGap: number; gapIncreaseEvery: number; gapIncrease: number };
type ExpandedTuning = { expandedGameplay?: OrdinalTuning; expandedCosmetic?: OrdinalTuning };
const expandedTuning = defaults.progression as typeof defaults.progression & ExpandedTuning;
/** The first seven costs preserve the established economy; later costs use the parent-approved config dated October 14, 2026. */
const gameplayRequirements = [...thresholds];
const cosmeticRequirements = Object.values(salvageThresholds).sort((a, b) => a - b);
function ordinalAmount(track: CatalogTrack, ordinal: number): number | undefined {
  const schedule = track === 'gameplay' ? gameplayRequirements : cosmeticRequirements;
  if (!Number.isSafeInteger(ordinal) || ordinal < 1 || ordinal > 10000) return undefined;
  if (ordinal <= schedule.length) return schedule[ordinal - 1];
  if (ordinal <= 7) return undefined;
  const tuning = track === 'gameplay' ? expandedTuning.expandedGameplay : expandedTuning.expandedCosmetic;
  const last = schedule[6];
  if (!tuning || !Number.isSafeInteger(tuning.baseGap) || tuning.baseGap <= 0
    || !Number.isSafeInteger(tuning.gapIncreaseEvery) || tuning.gapIncreaseEvery <= 0
    || !Number.isSafeInteger(tuning.gapIncrease) || tuning.gapIncrease < 0
    || !Number.isSafeInteger(last) || last < 0) return undefined;
  const count = ordinal - 7, fullPeriods = Math.floor(count / tuning.gapIncreaseEvery), remainder = count % tuning.gapIncreaseEvery;
  const increaseSteps = tuning.gapIncreaseEvery * fullPeriods * (fullPeriods - 1) / 2 + fullPeriods * remainder;
  const amount = last + count * tuning.baseGap + increaseSteps * tuning.gapIncrease;
  return Number.isSafeInteger(amount) ? amount : undefined;
}
export function requirementForOrdinal(track: CatalogTrack, ordinal: number): UnlockRequirement {
  const amount = ordinalAmount(track, ordinal), prior = ordinal > 1 ? ordinalAmount(track, ordinal - 1) : -1;
  const available = amount !== undefined && amount >= 0 && (ordinal === 1 || (prior !== undefined && amount > prior));
  return { track, ordinal, amount: available ? amount! : Number.POSITIVE_INFINITY, available };
}

const legacyAliases: Partial<Record<LoadoutSlot, Record<string, string>>> = {
  hull: { scout: 'hull.scout', comet: 'hull.comet', titan: 'hull.titan' },
  wings: { classic: 'wing.stub-fins', swept: 'wing.swept-delta' },
  canopy: {}, nozzle: {},
  trail: { mint: 'trail.mint-bubbles', gold: 'trail.solar-flare', flare: 'trail.prism-shards', amber: 'trail.amber-jet' },
  paint: { silver: 'palette.ghost-pearl', sunrise: 'palette.sunset-sorbet' },
  paintAccent: { silver: 'palette.ghost-pearl', sunrise: 'palette.sunset-sorbet' },
  weapon: { pulse: 'weapon.pulse-blaster', twin: 'weapon.twin-needles', prism: 'weapon.prism-lance' },
  decal: { none: 'decal.none', star: 'decal.star' },
  map: { starfield: 'map.starfield', ice: 'map.ice-ring', magma: 'map.magma-station' },
  power: { nova: 'pulse.nova-burst', shield: 'power.shield', slow: 'power.slow', magnet: 'power.magnet' },
};
const aliasesToLegacy: Partial<Record<LoadoutSlot, Record<string, string>>> = {
  hull: { 'hull.scout': 'scout', 'hull.comet': 'comet', 'hull.titan': 'titan' },
  wings: { 'wing.stub-fins': 'classic', 'wing.swept-delta': 'swept' },
  trail: { 'trail.mint-bubbles': 'mint', 'trail.solar-flare': 'gold', 'trail.prism-shards': 'flare', 'trail.amber-jet': 'amber' },
  paint: { 'palette.ghost-pearl': 'silver', 'palette.sunset-sorbet': 'sunrise' },
  weapon: { 'weapon.pulse-blaster': 'pulse', 'weapon.twin-needles': 'twin', 'weapon.prism-lance': 'prism' },
  decal: { 'decal.none': 'none', 'decal.star': 'star' },
  map: { 'map.starfield': 'starfield', 'map.ice-ring': 'ice', 'map.magma-station': 'magma' },
  power: { 'pulse.nova-burst': 'nova' },
};
export function canonicalItemId(slot: LoadoutSlot, id: string): string { return legacyAliases[slot]?.[id] ?? id; }
export function legacyItemId(slot: LoadoutSlot, id: string): string { return aliasesToLegacy[slot]?.[canonicalItemId(slot, id)] ?? id; }
export function isKnownLoadoutItem(slot: LoadoutSlot, id: string): boolean {
  const canonical = canonicalItemId(slot, id);
  return Boolean(equipment[slot]?.some(item => canonicalItemId(slot, item.id) === canonical));
}
export function isKnownInventoryPart(field: 'ownedParts' | 'ownedCosmetics', part: string): boolean {
  const split = part.indexOf(':'); if (split < 1) return false;
  const slot = part.slice(0, split) as LoadoutSlot, id = part.slice(split + 1);
  return (field !== 'ownedCosmetics' || isCosmeticSlot(slot)) && isKnownLoadoutItem(slot, id);
}

const categorySlot: Record<CatalogCategory, LoadoutSlot> = {
  hull: 'hull', wing: 'wings', canopy: 'canopy', nozzle: 'nozzle', palette: 'paint', trail: 'trail', weapon: 'weapon', pulse: 'power', map: 'map',
};
const categoryNames: Record<CatalogCategory, string> = {
  hull: 'Hull', wing: 'Wings', canopy: 'Canopy', nozzle: 'Nozzle', palette: 'Palette', trail: 'Trail', weapon: 'Weapon', pulse: 'Pulse', map: 'Map',
};
type EquipmentItem = { id: string; name: string; stars: number; salvage: number; track?: CatalogTrack; ordinal?: number; detail?: string; asset?: string; isStarter?: boolean };
const catalogTrackOrdinal = new Map<string, number>();
gameplayUnlockIds.forEach((id, index) => catalogTrackOrdinal.set(id, index + 1));
cosmeticUnlockIds.forEach((id, index) => catalogTrackOrdinal.set(id, index + 1));
const asEquipment = (item: CatalogEntity): EquipmentItem => {
  const ordinal = catalogTrackOrdinal.get(item.id) ?? 0;
  const requirement = ordinal ? requirementForOrdinal(item.track, ordinal) : { amount: 0, available: true };
  return { id: item.id, name: item.name, stars: item.track === 'gameplay' ? requirement.amount : 0,
    salvage: item.track === 'cosmetic' ? requirement.amount : 0, track: item.track, ordinal, detail: item.detail, asset: item.asset, isStarter: item.isStarter };
};
const byCategory = (category: CatalogCategory) => catalogEntities.filter(item => item.category === category).map(asEquipment);

const retainedLegacy: Partial<Record<LoadoutSlot, EquipmentItem[]>> = {
  hull: [{ id: 'hull.titan', name: 'Titan (legacy)', stars: 0, salvage: 0 }],
  decal: [{ id: 'decal.none', name: 'No decal', stars: 0, salvage: 0 }, { id: 'decal.star', name: 'Star cockpit decal', stars: 0, salvage: 0 }],
  power: [{ id: 'power.shield', name: 'Shield bubble (legacy)', stars: 25, salvage: 0 }, { id: 'power.slow', name: 'Slow field (legacy)', stars: 60, salvage: 0 }, { id: 'power.magnet', name: 'Pickup magnet (legacy)', stars: 110, salvage: 0 }],
};
function uniqueEquipment(slot: LoadoutSlot, items: EquipmentItem[]): EquipmentItem[] {
  const seen = new Set<string>();
  return items.filter(item => {
    const canonical = canonicalItemId(slot, item.id);
    if (seen.has(canonical)) return false;
    seen.add(canonical); return true;
  });
}
export const equipment: Record<LoadoutSlot, EquipmentItem[]> = {
  hull: uniqueEquipment('hull', [...byCategory('hull'), ...retainedLegacy.hull!]),
  wings: uniqueEquipment('wings', byCategory('wing')), canopy: uniqueEquipment('canopy', byCategory('canopy')), nozzle: uniqueEquipment('nozzle', byCategory('nozzle')),
  trail: uniqueEquipment('trail', byCategory('trail')), paint: uniqueEquipment('paint', byCategory('palette')), paintAccent: uniqueEquipment('paintAccent', byCategory('palette')),
  weapon: uniqueEquipment('weapon', byCategory('weapon')), decal: uniqueEquipment('decal', retainedLegacy.decal!), map: uniqueEquipment('map', byCategory('map')),
  power: uniqueEquipment('power', [...byCategory('pulse'), ...retainedLegacy.power!]),
};
const alwaysOwnedLegacyItems = new Set(['decal.none']);

const legacyRewards = [
  { stars: thresholds[0], name: 'Twin cannon', icon: 'Ⅱ', parts: ['weapon:twin'] },
  { stars: thresholds[1], name: 'Ice Ring', icon: '❄', parts: ['map:ice'] },
  { stars: thresholds[2], name: 'Shield bubble', icon: '⬡', parts: ['power:shield'] },
  { stars: thresholds[3], name: 'Prism beam', icon: '✧', parts: ['weapon:prism'] },
  { stars: thresholds[4], name: 'Slow field', icon: '◉', parts: ['power:slow'] },
  { stars: thresholds[5], name: 'Magma Station', icon: '♨', parts: ['map:magma'] },
  { stars: thresholds[6], name: 'Pickup magnet', icon: '⊛', parts: ['power:magnet'] },
];
export const rewards = gameplayUnlockIds.map((id, index) => {
  const item = catalogById.get(id)!;
  const requirement = requirementForOrdinal('gameplay', index + 1);
  const slot = categorySlot[item.category];
  return { stars: requirement.amount, name: item.name, icon: '✦', parts: [`${slot}:${id}`] };
});

const legacyThresholds: Record<string, Record<string, number>> = {
  hull: { scout: 0, comet: 45, titan: 100 }, wings: { classic: 0, swept: 30 },
  trail: { mint: 0, gold: 5, flare: 100 }, paint: { silver: 0, sunrise: 5 },
  weapon: { pulse: 0, twin: 12, prism: 75 }, decal: { none: 0, star: 30 },
  map: { starfield: 0, ice: 20, magma: 60 }, power: { nova: 0, shield: 0, slow: 0, magnet: 0 },
};
const legacySalvageThresholds: Partial<Record<LoadoutSlot, Record<string, number>>> = {
  hull: { scout: 0, comet: salvageThresholds.comet, titan: salvageThresholds.titan },
  wings: { classic: 0, swept: salvageThresholds.swept },
  trail: { mint: 0, gold: salvageThresholds.gold, flare: salvageThresholds.flare, amber: 0 },
  paint: { silver: 0, sunrise: salvageThresholds.sunrise }, paintAccent: { silver: 0, sunrise: salvageThresholds.sunrise },
  decal: { none: 0, star: salvageThresholds.star },
};
const versionTwoThresholds: typeof legacyThresholds = {
  hull: { scout: 0, comet: 60, titan: 160 }, wings: { classic: 0, swept: 40 },
  trail: { mint: 0, gold: 5, flare: 160 }, paint: { silver: 0, sunrise: 5 },
  weapon: { pulse: 0, twin: 15, prism: 120 }, decal: { none: 0, star: 40 },
  map: { starfield: 0, ice: 90, magma: 160 }, power: { nova: 0, shield: 25, slow: 70, magnet: 110 },
};
export function legacyOwnedParts(stars: number, version = 1): string[] {
  if (version === 4) return ['hull:scout', 'wings:classic', 'trail:mint', 'paint:silver', 'weapon:pulse', 'decal:none', 'map:starfield', 'power:nova'];
  const catalog = version === 3 ? { ...versionTwoThresholds,
    hull: { scout: 0 }, wings: { classic: 0 }, trail: { mint: 0 }, paint: { silver: 0 }, decal: { none: 0 },
    weapon: { pulse: 0, twin: 5, prism: 40 }, map: { starfield: 0, ice: 15, magma: 60 }, power: { nova: 0, shield: 25, slow: 80, magnet: 110 } }
    : version === 2 ? versionTwoThresholds : legacyThresholds;
  return Object.entries(catalog).flatMap(([slot, items]) => Object.entries(items).filter(([, threshold]) => threshold <= stars).map(([id]) => `${slot}:${id}`));
}
const legacyCosmeticSet = new Set(['hull:comet', 'hull:titan', 'wings:swept', 'trail:gold', 'trail:flare', 'paint:sunrise', 'decal:star']);
export function legacyCosmetics(stars: number, ownedParts: string[] = []): string[] { return legacyOwnedParts(stars).concat(ownedParts).filter(part => legacyCosmeticSet.has(part)); }
function legacySalvageParts(salvage: number): string[] {
  const thresholdsByPart: Record<string, number> = { 'paint:sunrise': salvageThresholds.sunrise, 'trail:gold': salvageThresholds.gold,
    'hull:comet': salvageThresholds.comet, 'wings:swept': salvageThresholds.swept, 'decal:star': salvageThresholds.star,
    'trail:flare': salvageThresholds.flare, 'hull:titan': salvageThresholds.titan };
  return Object.entries(thresholdsByPart).filter(([, threshold]) => threshold <= salvage).map(([part]) => part);
}
export function isCosmeticSlot(slot: LoadoutSlot): boolean { return ['hull', 'wings', 'canopy', 'nozzle', 'trail', 'paint', 'paintAccent', 'decal'].includes(slot); }
const oldPartToCanonical = (part: string): string => {
  const split = part.indexOf(':'); if (split < 0) return part;
  const slot = part.slice(0, split) as LoadoutSlot;
  return `${slot === 'paintAccent' ? 'paint' : slot}:${canonicalItemId(slot, part.slice(split + 1))}`;
};
function hasOwned(slot: LoadoutSlot, id: string, owned: string[]): boolean {
  const canonical = `${slot === 'paintAccent' ? 'paint' : slot}:${canonicalItemId(slot, id)}`;
  return owned.some(part => oldPartToCanonical(part) === canonical);
}
function ownedIndex(owned: string[]): Set<string> {
  const index = new Set<string>();
  for (const part of owned) index.add(oldPartToCanonical(part));
  return index;
}
function indexedHasOwned(slot: LoadoutSlot, id: string, index: Set<string>): boolean {
  return index.has(`${slot === 'paintAccent' ? 'paint' : slot}:${canonicalItemId(slot, id)}`);
}
export function normalizeInventory(stored: Inventory): Inventory {
  if ((stored.progressionVersion ?? 1) > progressionVersion) throw new Error('This save needs a newer version of WordShip.');
  const prior = stored.ownedParts ?? [];
  const migratingLegacy = (stored.progressionVersion ?? 1) <= 4;
  const grants = migratingLegacy ? [...legacyOwnedParts(stored.lifetimeStars, stored.progressionVersion ?? 1),
    ...(stored.progressionVersion === 4 ? legacyRewards.filter(reward => reward.stars <= stored.lifetimeStars).flatMap(reward => reward.parts) : [])] : [];
  const legacy = [...prior, ...grants];
  const canonicalOwned = (parts: string[]) => parts.map(oldPartToCanonical);
  const cosmetics = legacy.filter(part => isCosmeticSlot(part.slice(0, part.indexOf(':')) as LoadoutSlot));
  const gameplay = legacy.filter(part => !isCosmeticSlot(part.slice(0, part.indexOf(':')) as LoadoutSlot));
  const grantedGameplay = [
    ...gameplayRewards(stored.lifetimeStars).flatMap(reward => reward.parts),
  ];
  const ownGameplay = [...new Set([...gameplay, ...grantedGameplay, ...canonicalOwned([...gameplay, ...grantedGameplay])])];
  const grantedCosmetics = cosmeticRewards(stored.salvage ?? 0).flatMap(reward => reward.parts);
  const priorSalvageUnlocks = migratingLegacy ? legacySalvageParts(stored.salvage ?? 0) : [];
  const allCosmetics = [...(stored.ownedCosmetics ?? []), ...cosmetics, ...priorSalvageUnlocks, ...grantedCosmetics];
  const ownCosmetics = [...new Set([...allCosmetics, ...canonicalOwned(allCosmetics)])];
  return { ...stored, progressionVersion, salvage: stored.salvage ?? 0,
    ownedParts: [...new Set(ownGameplay)], ownedCosmetics: [...new Set(ownCosmetics)] };
}
function itemRequirement(slot: LoadoutSlot, item: EquipmentItem): number {
  if (item.isStarter || starterItemIds.includes(item.id) || alwaysOwnedLegacyItems.has(item.id)) return 0;
  if (item.track && item.ordinal) return requirementForOrdinal(item.track, item.ordinal).amount;
  return isCosmeticSlot(slot) ? item.salvage : item.stars;
}
export function isPartUnlocked(slot: LoadoutSlot, id: string, stars: number, ownedParts: string[] = [], salvage = 0, ownedCosmetics: string[] = []): boolean {
  const canonical = canonicalItemId(slot, id);
  const item = equipment[slot]?.find(option => canonicalItemId(slot, option.id) === canonical);
  if (!item) return false;
  if (hasOwned(slot, canonical, ownedParts) || hasOwned(slot, canonical, ownedCosmetics)) return true;
  if (!catalogById.has(canonical) && !starterItemIds.includes(canonical) && !alwaysOwnedLegacyItems.has(canonical)) return false;
  const requirement = itemRequirement(slot, item);
  return Number.isFinite(requirement) && (isCosmeticSlot(slot) ? requirement <= salvage : requirement <= stars);
}
export function resolveLoadout(saved: Partial<Loadout> | undefined, stars: number, ownedParts: string[] = [], salvage = 0, ownedCosmetics: string[] = []): Loadout {
  const fallback: Loadout = { hull: 'hull.scout', wings: 'wing.stub-fins', canopy: 'canopy.glass-drop', nozzle: 'nozzle.single-jet',
    trail: isPartUnlocked('trail', 'gold', stars, ownedParts, salvage, ownedCosmetics) ? 'trail.solar-flare' : 'trail.amber-jet',
    paint: 'palette.sky-pilot', paintAccent: 'palette.sky-pilot', weapon: 'weapon.pulse-blaster',
    decal: 'decal.none', map: 'map.starfield', power: 'pulse.nova-burst' };
  const result = { ...fallback } as Loadout;
  for (const slot of Object.keys(equipment) as LoadoutSlot[]) {
    const savedId = saved?.[slot];
    if (typeof savedId === 'string') {
      const canonical = canonicalItemId(slot, savedId);
      if (isPartUnlocked(slot, canonical, stars, ownedParts, salvage, ownedCosmetics)) result[slot] = canonical;
    }
  }
  return result;
}
export function validateLoadout(candidate: Loadout, stars: number, ownedParts: string[] = [], salvage = 0, ownedCosmetics: string[] = []): void {
  if ((Object.keys(candidate) as LoadoutSlot[]).some(slot => candidate[slot] !== undefined
    && !isPartUnlocked(slot, candidate[slot]!, stars, ownedParts, salvage, ownedCosmetics)))
    throw new Error('That part is not unlocked yet. Keep your current ship and try again.');
}

export function nextReward(stars: number, ownedParts: string[] = []) { return rewards.find(reward => reward.stars > stars && reward.parts.some(part => !hasOwned(part.split(':')[0] as LoadoutSlot, part.split(':')[1], ownedParts))); }
export function earnedRewards(before: number, after: number, ownedParts: string[] = []) {
  return rewards.filter(reward => reward.stars > before && reward.stars <= after && reward.parts.some(part => !hasOwned(part.split(':')[0] as LoadoutSlot, part.split(':')[1], ownedParts)));
}
function queueRewards(track: CatalogTrack, balance: number, owned: string[] = []) {
  const ids = track === 'gameplay' ? gameplayUnlockIds : cosmeticUnlockIds;
  const ownership = ownedIndex(owned);
  return ids.flatMap((id, index) => {
    const requirement = requirementForOrdinal(track, index + 1), item = catalogEntities.find(entry => entry.id === id)!;
    const slot = categorySlot[item.category], fullOwned = `${slot}:${id}`;
    return requirement.available && requirement.amount <= balance && !indexedHasOwned(slot, id, ownership) ? [{ amount: requirement.amount, name: item.name, parts: [fullOwned], id }] : [];
  });
}
export const cosmeticRewards = (salvage: number, owned: string[] = []) => {
  return queueRewards('cosmetic', salvage, owned).map(item => ({ salvage: item.amount, name: item.name, parts: item.parts }));
};
export const nextCosmetic = (salvage: number, owned: string[] = []) => cosmeticUnlockIds.flatMap((id, index) => {
  const requirement = requirementForOrdinal('cosmetic', index + 1), item = catalogEntities.find(entry => entry.id === id)!;
  const slot = categorySlot[item.category];
  return !hasOwned(slot, id, owned) && (!requirement.available || requirement.amount > salvage)
    ? [{ salvage: requirement.amount, requirementAvailable: requirement.available, name: item.name, slot, id }] : [];
})[0];
export const gameplayRewards = (stars: number, owned: string[] = []) => queueRewards('gameplay', stars, owned);
export const nextGameplayReward = (stars: number, owned: string[] = []) => gameplayUnlockIds.flatMap((id, index) => {
  const requirement = requirementForOrdinal('gameplay', index + 1), item = catalogEntities.find(entry => entry.id === id)!;
  const slot = categorySlot[item.category];
  return !hasOwned(slot, id, owned) && (!requirement.available || requirement.amount > stars)
    ? [{ stars: requirement.amount, requirementAvailable: requirement.available, name: item.name, slot, id }] : [];
})[0];
export function shipArt(loadout: Loadout): string {
  const hull = legacyItemId('hull', loadout.hull), wings = legacyItemId('wings', loadout.wings), paint = legacyItemId('paint', loadout.paint), weapon = legacyItemId('weapon', loadout.weapon);
  const decal = legacyItemId('decal', loadout.decal);
  return `/assets/art/ships/${hull}-${wings}-${paint}-${decal}-${weapon}.svg`;
}
export function shipName(loadout: Loadout): string { return equipment.hull.find(item => canonicalItemId('hull', item.id) === canonicalItemId('hull', loadout.hull))?.name ?? 'Scout'; }
export function mapName(loadout: Loadout): string { return equipment.map.find(item => canonicalItemId('map', item.id) === canonicalItemId('map', loadout.map))?.name ?? 'Starfield'; }

export const equipmentSlotOrder = ['hull', 'wings', 'canopy', 'nozzle', 'paint', 'paintAccent', 'trail', 'weapon', 'power', 'map', 'decal'] as const satisfies readonly LoadoutSlot[];
export const catalogSlotForItem = (id: string): LoadoutSlot | undefined => {
  const item = catalogEntities.find(entry => entry.id === id); return item ? categorySlot[item.category] : undefined;
};
export const catalogSlotNames = categoryNames;
