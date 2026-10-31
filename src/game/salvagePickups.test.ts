import { describe, expect, it } from 'vitest';
import { SalvagePickups } from './salvagePickups';

describe('collectible salvage', () => {
  it('does not grant a kill immediately, freezes when paused and collects an enemy ID only once', () => {
    const pickups = new SalvagePickups(); pickups.drop('enemy', 360, 900);
    expect(pickups.update(.05, { x: 48, y: 1170 })).toEqual([]);
    const before = { ...pickups.items[0] };
    expect(pickups.update(0, { x: 360, y: 900 })).toEqual([]); expect(pickups.items[0]).toEqual(before);
    expect(pickups.update(.05, { x: 360, y: 900 })).toEqual([expect.objectContaining({ id: 'enemy' })]);
    pickups.drop('enemy', 360, 900);
    expect(pickups.update(.05, { x: 360, y: 900 })).toEqual([]);
  });
  it('keeps drops reachable and provides a post-boss magnetic collection sweep', () => {
    const pickups = new SalvagePickups(); pickups.drop('boss', -100, -100);
    expect(pickups.items[0]).toMatchObject({ x: 48, y: 415 });
    const collected: string[] = [];
    for (let i = 0; i < 80; i++) collected.push(...pickups.update(.05, { x: 672, y: 1170 }, true).map(item => item.id));
    expect(collected).toEqual(['boss']);
  });
});
