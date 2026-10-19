import { describe, expect, it } from 'vitest';
import { canonicalItemId, cosmeticRewards, earnedRewards, equipment, gameplayRewards, isCosmeticSlot, isKnownLoadoutItem, isPartUnlocked, nextCosmetic, nextGameplayReward, nextReward, normalizeInventory, progressionVersion, requirementForOrdinal, resolveLoadout, rewards, validateLoadout, type LoadoutSlot } from './progression';
import { catalogEntities, cosmeticUnlockIds, gameplayUnlockIds, starterItemIds, unlockCatalog } from '../expansion/catalog';
import defaults from '../../default-config.json';

describe('permanent ship progression', () => {
  it.each([[4, 5], [14, 15], [24, 25], [39, 40], [59, 60], [79, 80], [109, 110]])('reveals the reward at %i -> %i exactly once', (before, after) => {
    expect(nextReward(before)?.stars).toBe(after);
    expect(earnedRewards(before, after)).toHaveLength(1);
    expect(earnedRewards(after, after)).toEqual([]);
    expect(nextReward(after)?.stars).not.toBe(after);
  });
  it('handles several crossed thresholds and a completed collection without spending stars', () => {
    expect(earnedRewards(4, 45).map(reward => reward.stars)).toEqual([5, 15, 25, 40]);
    expect(nextReward(45)?.stars).toBe(60);
    expect(earnedRewards(45, 110).map(reward => reward.stars)).toEqual([60, 80, 110]);
    const ownedAt110 = gameplayRewards(110).flatMap(item => item.parts);
    expect(nextReward(110, ownedAt110)).toMatchObject({ stars: requirementForOrdinal('gameplay', 8).amount, name: 'Stream Laser' });
    expect(nextReward(100000, rewards.flatMap(item => item.parts))).toBeUndefined();
    expect(rewards.slice(0, 7).map(reward => reward.parts[0].split(':')[1])).toEqual(gameplayUnlockIds.slice(0, 7));
    expect(nextReward(0, ['weapon:twin'])?.stars).toBe(15);
  });
  it('rejects every locked slot, accepts it at its threshold, and leaves other slots unchanged', () => {
    for (const slot of Object.keys(equipment) as LoadoutSlot[]) for (const item of equipment[slot]) {
      const outfit = { ...resolveLoadout(undefined, 0), [slot]: item.id };
      const legacyOwned = catalogEntities.some(entry => entry.id === item.id) || starterItemIds.includes(item.id) || item.id === 'decal.none'
        ? [] : [`${slot}:${item.id}`];
      if (isCosmeticSlot(slot) && item.salvage > 0 && Number.isFinite(item.salvage)) expect(() => validateLoadout(outfit, 100000, [], item.salvage - 1)).toThrow('not unlocked');
      if (item.stars > 0) expect(() => validateLoadout(outfit, item.stars - 1, [], 100000)).toThrow('not unlocked');
      if (!Number.isFinite(item.stars) || !Number.isFinite(item.salvage)) {
        expect(() => validateLoadout(outfit, 100000, [], 100000)).toThrow('not unlocked');
      } else {
        expect(() => validateLoadout(outfit, item.stars, legacyOwned, item.salvage)).not.toThrow();
        expect(resolveLoadout(outfit, item.stars, legacyOwned, item.salvage)).toMatchObject({ [slot]: item.id });
      }
    }
  });
  it('retains old gold engines, falls back from unknown/locked parts, and never auto-equips over saved choices', () => {
    expect(resolveLoadout(undefined, 4).trail).toBe('trail.amber-jet');
    expect(resolveLoadout(undefined, 100000).trail).toBe('trail.amber-jet');
    const legacy = normalizeInventory({ profileId: 'old', lifetimeStars: 5 });
    expect(resolveLoadout(undefined, 5, legacy.ownedParts, 0, legacy.ownedCosmetics).trail).toBe('trail.solar-flare');
    const original = resolveLoadout(undefined, 0);
    expect(resolveLoadout(original, 100)).toEqual(original);
    expect(resolveLoadout({ hull: 'comet', map: 'ice' }, 14)).toMatchObject({ hull: 'hull.scout', map: 'map.starfield' });
    expect(resolveLoadout({ hull: 'unknown' } as never, 45).hull).toBe('hull.scout');
  });
  it('migrates each catalog without granting unearned cosmetics or dropping previous map access', () => {
    const old = normalizeInventory({ profileId: 'old', lifetimeStars: 45 });
    expect(old.ownedCosmetics).toContain('hull:comet');
    const v2 = normalizeInventory({ profileId: 'newer', lifetimeStars: 45, progressionVersion: 2, ownedParts: [] });
    expect(v2.ownedCosmetics).not.toContain('hull:comet'); expect(v2.ownedCosmetics).toContain('wings:swept');
    const v3 = normalizeInventory({ profileId: 'split', lifetimeStars: 60, progressionVersion: 3, ownedParts: [], ownedCosmetics: [], salvage: 0 });
    expect(v3.ownedParts).toContain('map:magma'); expect(v3.ownedCosmetics).not.toContain('hull:comet');
    expect(normalizeInventory({ ...v3, lifetimeStars: 0 }).ownedParts).toEqual(v3.ownedParts);
    expect(v3.progressionVersion).toBe(progressionVersion);
  });
  it('uses all 9 starters and the exact ordered 45 gameplay and 98 cosmetic IDs from the pack', () => {
    expect(starterItemIds).toEqual(unlockCatalog.starterItemIds);
    expect(starterItemIds).toHaveLength(9);
    expect(gameplayUnlockIds).toEqual(unlockCatalog.unlockOrder.gameplay.map(row => row.id));
    expect(cosmeticUnlockIds).toEqual(unlockCatalog.unlockOrder.cosmetic.map(row => row.id));
    expect(gameplayUnlockIds).toHaveLength(45); expect(cosmeticUnlockIds).toHaveLength(98);
    expect(catalogEntities.filter(item => item.isStarter)).toHaveLength(9);
    expect(gameplayRewards(5).map(item => item.id)).toEqual(['weapon.twin-needles']);
    expect(gameplayRewards(15).map(item => item.id)).toEqual(['weapon.twin-needles', 'map.ice-ring']);
    expect(gameplayRewards(110).map(item => item.id)).toEqual(gameplayUnlockIds.slice(0, 7));
    const firstSevenOwned = gameplayRewards(110).flatMap(item => item.parts);
    expect(nextGameplayReward(110, firstSevenOwned)?.id).toBe(gameplayUnlockIds[7]);
    expect(nextGameplayReward(110, firstSevenOwned)).toMatchObject({ stars: requirementForOrdinal('gameplay', 8).amount, requirementAvailable: true });
    const firstSevenCosmetics = cosmeticRewards(30).flatMap(item => item.parts);
    expect(nextCosmetic(30, firstSevenCosmetics)).toMatchObject({ id: cosmeticUnlockIds[7], salvage: 38, requirementAvailable: true });
  });
  it('exposes one builder row per canonical item while retaining all legacy aliases', () => {
    for (const slot of Object.keys(equipment) as LoadoutSlot[]) {
      const ids = equipment[slot].map(item => canonicalItemId(slot, item.id));
      expect(new Set(ids).size, slot).toBe(ids.length);
    }
    expect(equipment.hull.filter(item => item.id === 'hull.scout')).toHaveLength(1);
    expect(equipment.hull.some(item => item.id === 'hull.titan')).toBe(true);
    expect(canonicalItemId('hull', 'scout')).toBe('hull.scout');
    expect(canonicalItemId('power', 'magnet')).toBe('power.magnet');
    expect(isKnownLoadoutItem('hull', 'scout')).toBe(true);
    expect(isKnownLoadoutItem('power', 'magnet')).toBe(true);
  });
  it('keeps later thresholds unavailable and confines first seven ordinal costs to the existing schedules', () => {
    expect(gameplayUnlockIds.slice(0, 7)).toEqual(['weapon.twin-needles', 'map.ice-ring', 'weapon.triple-spear', 'pulse.shock-ring', 'weapon.quad-rail', 'map.magma-station', 'weapon.fivefold-fan']);
    expect(cosmeticUnlockIds.slice(0, 7)).toEqual(['palette.firecracker', 'trail.ice-spray', 'wing.swept-delta', 'canopy.twin-canopy', 'hull.dart', 'nozzle.twin-jet', 'palette.mint-ranger']);
    expect(Array.from({ length: 7 }, (_, i) => requirementForOrdinal('gameplay', i + 1).amount)).toEqual([5, 15, 25, 40, 60, 80, 110]);
    expect(Array.from({ length: 7 }, (_, i) => requirementForOrdinal('cosmetic', i + 1).amount)).toEqual([4, 6, 8, 12, 15, 24, 30]);
    const config = defaults.progression as typeof defaults.progression & { expandedGameplay: { baseGap: number; gapIncreaseEvery: number; gapIncrease: number }; expandedCosmetic: { baseGap: number; gapIncreaseEvery: number; gapIncrease: number } };
    for (const [track, count, tuning, seed] of [
      ['gameplay', gameplayUnlockIds.length, config.expandedGameplay, [5, 15, 25, 40, 60, 80, 110]] as const,
      ['cosmetic', cosmeticUnlockIds.length, config.expandedCosmetic, [4, 6, 8, 12, 15, 24, 30]] as const,
    ]) {
      const values = Array.from({ length: count }, (_, index) => requirementForOrdinal(track, index + 1));
      expect(values.slice(0, 7).map(item => item.amount)).toEqual(seed);
      expect(values.every(item => item.available && Number.isSafeInteger(item.amount))).toBe(true);
      expect(values.slice(1).every((item, index) => item.amount > values[index].amount)).toBe(true);
      if (track === 'gameplay') {
        values.slice(1).forEach((item, index) => {
          expect(earnedRewards(values[index].amount, item.amount).map(reward => reward.stars)).toContain(item.amount);
        });
      }
      expect(values[7].amount).toBe(seed[6] + tuning.baseGap);
      expect(requirementForOrdinal(track, 8 + tuning.gapIncreaseEvery).amount - values[7].amount)
        .toBe(tuning.gapIncreaseEvery * tuning.baseGap + tuning.gapIncrease);
    }
    expect(config.expandedGameplay).toEqual({ baseGap: 12, gapIncreaseEvery: 12, gapIncrease: 1 });
    const laterGaps = Array.from({ length: gameplayUnlockIds.length - 7 }, (_, index) =>
      requirementForOrdinal('gameplay', index + 8).amount - requirementForOrdinal('gameplay', index + 7).amount);
    expect(Math.min(...laterGaps)).toBe(12);
    expect(Math.max(...laterGaps)).toBe(15);
    expect(nextReward(100000)).toBeUndefined();
  });
  it('keeps gameplay and cosmetic balances separate and retains old ownership through migration', () => {
    expect(isPartUnlocked('weapon', 'weapon.twin-needles', 5, [], 0)).toBe(true);
    expect(isPartUnlocked('weapon', 'weapon.triple-spear', 0, [], 1000)).toBe(false);
    expect(isPartUnlocked('hull', 'hull.dart', 1000, [], 0)).toBe(false);
    expect(isPartUnlocked('hull', 'hull.dart', 0, [], 4)).toBe(false);
    expect(isPartUnlocked('paint', 'palette.firecracker', 1000, [], 0)).toBe(false);
    expect(isPartUnlocked('paint', 'palette.firecracker', 0, [], 4)).toBe(true);
    const migrated = normalizeInventory({ profileId: 'legacy', lifetimeStars: 110, salvage: 30, progressionVersion: 4,
      ownedParts: ['hull:titan', 'decal:star', 'power:magnet'], ownedCosmetics: ['hull:titan', 'paint:sunrise'] });
    expect(migrated.ownedParts).toEqual(expect.arrayContaining(['power:magnet', 'power:power.magnet']));
    expect(migrated.ownedCosmetics).toEqual(expect.arrayContaining(['hull:titan', 'decal:star', 'paint:sunrise', 'hull:hull.titan']));
    const afterRetune = normalizeInventory({ ...migrated, lifetimeStars: 140 });
    expect(afterRetune.ownedParts ?? []).toEqual(expect.arrayContaining(migrated.ownedParts ?? []));
    expect(afterRetune.ownedCosmetics ?? []).toEqual(expect.arrayContaining(migrated.ownedCosmetics ?? []));
    expect(resolveLoadout({ hull: 'hull.titan', wings: 'wing.stub-fins', trail: 'trail.amber-jet', paint: 'palette.sky-pilot',
      paintAccent: 'palette.firecracker', weapon: 'weapon.pulse-blaster', decal: 'decal.star', map: 'map.starfield', power: 'pulse.nova-burst' },
      migrated.lifetimeStars, migrated.ownedParts, migrated.salvage, migrated.ownedCosmetics)).toMatchObject({ hull: 'hull.titan', decal: 'decal.star', paintAccent: 'palette.firecracker' });
  });
  it('does not apply legacy reward costs to new version-5 profiles', () => {
    const fresh = normalizeInventory({ profileId: 'fresh', lifetimeStars: 110, salvage: 30, progressionVersion, ownedParts: [], ownedCosmetics: [] });
    expect(fresh.ownedParts).not.toEqual(expect.arrayContaining(['power:shield', 'power:magnet', 'power:power.shield', 'power:power.magnet']));
    expect(fresh.ownedCosmetics).not.toEqual(expect.arrayContaining(['hull:titan', 'decal:star', 'hull:hull.titan']));
    expect(fresh.ownedParts).toContain('weapon:weapon.fivefold-fan');
    expect(fresh.ownedCosmetics).toContain('paint:palette.firecracker');
    const old = normalizeInventory({ profileId: 'old-v4', lifetimeStars: 110, salvage: 30, progressionVersion: 4, ownedParts: [], ownedCosmetics: [] });
    expect(old.ownedParts).toEqual(expect.arrayContaining(['power:shield', 'power:magnet']));
    expect(old.ownedCosmetics).toEqual(expect.arrayContaining(['hull:titan', 'decal:star']));
  });
  it('keeps earned palettes available to both independent color channels after counts are lowered', () => {
    const earned = normalizeInventory({ profileId: 'palette-owner', lifetimeStars: 0, salvage: 4, progressionVersion,
      ownedParts: [], ownedCosmetics: [] });
    const lowered = normalizeInventory({ ...earned, salvage: 0 });
    for (const slot of ['paint', 'paintAccent'] as const) {
      expect(isPartUnlocked(slot, 'palette.firecracker', 0, [], 0, lowered.ownedCosmetics)).toBe(true);
      expect(isPartUnlocked(slot, 'palette.sunset-sorbet', 0, [], 0, ['paint:sunrise'])).toBe(true);
      expect(isPartUnlocked(slot, 'palette.galaxy-pride', 0, [], 0, lowered.ownedCosmetics)).toBe(false);
    }
    const outfit = { ...resolveLoadout(undefined, 0), paint: 'palette.sky-pilot', paintAccent: 'palette.firecracker' };
    expect(resolveLoadout(outfit, 0, [], 0, lowered.ownedCosmetics)).toMatchObject({ paint: outfit.paint, paintAccent: outfit.paintAccent });
    expect(() => validateLoadout(outfit, 0, [], 0, lowered.ownedCosmetics)).not.toThrow();
    const imported = normalizeInventory({ ...lowered, ownedCosmetics: ['paintAccent:palette.firecracker'] });
    expect(imported.ownedCosmetics).toEqual(expect.arrayContaining(['paintAccent:palette.firecracker', 'paint:palette.firecracker']));
  });
});
