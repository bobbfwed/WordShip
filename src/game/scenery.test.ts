import { expect, it } from 'vitest';
import { MAP_IDS, formationPoint, mapLayerPath, parallaxRates } from './scenery';

it('defines 14 maps with three distinct parallax layers and safe combat formations', () => {
  expect(MAP_IDS).toHaveLength(14);
  for (const map of MAP_IDS) {
    const paths = (['far','mid','near'] as const).map(layer => mapLayerPath(map, layer));
    expect(new Set(paths).size).toBe(3);
    expect(paths.every(path => path.startsWith('/assets/expansion/maps/'))).toBe(true);
    for (let i = 0; i < 10; i++) {
      const point = formationPoint(map, i, 10);
      expect(point.x).toBeGreaterThanOrEqual(45);
      expect(point.x).toBeLessThanOrEqual(675);
      expect(point.y).toBeLessThan(0);
    }
  }
  const formations = MAP_IDS.map(map => JSON.stringify(Array.from({ length: 8 }, (_, i) => formationPoint(map, i, 8))));
  expect(new Set(formations).size).toBe(14);
  expect(parallaxRates(false)).toEqual([7, 18, 36]);
  expect(parallaxRates(true)).toEqual([2.8000000000000003, 7.2, 14.4]);
});
