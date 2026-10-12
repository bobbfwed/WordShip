import { describe, expect, it } from 'vitest';
import { earnedRewards, equipment, isCosmeticSlot, nextReward, normalizeInventory, progressionVersion, resolveLoadout, rewards, validateLoadout, type LoadoutSlot } from './progression';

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
    expect(nextReward(110)).toBeUndefined();
    const slots = rewards.map(reward => reward.parts[0].split(':')[0]);
    expect(slots.every((slot, index) => !index || slot !== slots[index - 1])).toBe(true);
    expect(nextReward(0, ['weapon:twin'])?.stars).toBe(15);
  });
  it('rejects every locked slot, accepts it at its threshold, and leaves other slots unchanged', () => {
    for (const slot of Object.keys(equipment) as LoadoutSlot[]) for (const item of equipment[slot]) {
      const outfit = { ...resolveLoadout(undefined, 0), [slot]: item.id };
      if (isCosmeticSlot(slot) && item.salvage > 0) expect(() => validateLoadout(outfit, 100000, [], item.salvage - 1)).toThrow('not unlocked');
      if (item.stars > 0) expect(() => validateLoadout(outfit, item.stars - 1, [], 100000)).toThrow('not unlocked');
      expect(() => validateLoadout(outfit, item.stars, [], item.salvage)).not.toThrow();
      expect(resolveLoadout(outfit, item.stars, [], item.salvage)).toEqual(outfit);
    }
  });
  it('retains old gold engines, falls back from unknown/locked parts, and never auto-equips over saved choices', () => {
    expect(resolveLoadout(undefined, 4).trail).toBe('mint');
    expect(resolveLoadout(undefined, 100000).trail).toBe('mint');
    const legacy = normalizeInventory({ profileId: 'old', lifetimeStars: 5 });
    expect(resolveLoadout(undefined, 5, legacy.ownedParts, 0, legacy.ownedCosmetics).trail).toBe('gold');
    const original = resolveLoadout(undefined, 0);
    expect(resolveLoadout(original, 100)).toEqual(original);
    expect(resolveLoadout({ hull: 'comet', map: 'ice' }, 14)).toMatchObject({ hull: 'scout', map: 'starfield' });
    expect(resolveLoadout({ hull: 'unknown' } as never, 45).hull).toBe('scout');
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
});
