import { describe, expect, it } from 'vitest';
import { earnedRewards, equipment, nextReward, resolveLoadout, validateLoadout, type LoadoutSlot } from './progression';

describe('permanent ship progression', () => {
  it.each([[4, 5], [11, 12], [19, 20], [29, 30], [44, 45], [59, 60], [74, 75], [99, 100]])('reveals the reward at %i -> %i exactly once', (before, after) => {
    expect(nextReward(before)?.stars).toBe(after);
    expect(earnedRewards(before, after)).toHaveLength(1);
    expect(earnedRewards(after, after)).toEqual([]);
    expect(nextReward(after)?.stars).not.toBe(after);
  });
  it('handles several crossed thresholds and a completed collection without spending stars', () => {
    expect(earnedRewards(4, 45).map(reward => reward.stars)).toEqual([5, 12, 20, 30, 45]);
    expect(nextReward(45)?.stars).toBe(60);
    expect(earnedRewards(45, 100).map(reward => reward.stars)).toEqual([60, 75, 100]);
    expect(nextReward(100)).toBeUndefined();
  });
  it('rejects every locked slot, accepts it at its threshold, and leaves other slots unchanged', () => {
    for (const slot of Object.keys(equipment) as LoadoutSlot[]) for (const item of equipment[slot]) {
      const outfit = { ...resolveLoadout(undefined, 0), [slot]: item.id };
      if (item.stars > 0) expect(() => validateLoadout(outfit, item.stars - 1)).toThrow('not unlocked');
      expect(() => validateLoadout(outfit, item.stars)).not.toThrow();
      expect(resolveLoadout(outfit, item.stars)).toEqual(outfit);
    }
  });
  it('retains old gold engines, falls back from unknown/locked parts, and never auto-equips over saved choices', () => {
    expect(resolveLoadout(undefined, 4).trail).toBe('mint');
    expect(resolveLoadout(undefined, 5).trail).toBe('gold');
    const original = resolveLoadout(undefined, 0);
    expect(resolveLoadout(original, 100)).toEqual(original);
    expect(resolveLoadout({ hull: 'comet', map: 'ice' }, 19)).toMatchObject({ hull: 'scout', map: 'starfield' });
    expect(resolveLoadout({ hull: 'unknown' } as never, 45).hull).toBe('scout');
  });
});
