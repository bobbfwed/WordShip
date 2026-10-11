import { expect, it } from 'vitest';
import { podLayout } from './podLayout';
import { clampShip, MISSION_BOUNDS } from '../platform/flight';

it('keeps all four choices in the flight area and apart in narrow and wide layouts', () => {
  for (const column of [false, true]) for (const count of [1, 2, 3, 4]) {
    const pods = podLayout(count, column);
    for (const pod of pods) { expect(pod.x).toBeGreaterThanOrEqual(90); expect(pod.x).toBeLessThanOrEqual(630); expect(pod.targetY).toBeLessThan(1170);
      expect(clampShip({ x: pod.x, y: pod.targetY }, MISSION_BOUNDS)).toEqual({ x: pod.x, y: pod.targetY }); }
    for (let i = 0; i < pods.length; i++) for (const other of pods.slice(i + 1)) {
      expect(Math.abs(other.x - pods[i].x) >= 180 || Math.abs(other.targetY - pods[i].targetY) >= 200).toBe(true);
    }
  }
});
