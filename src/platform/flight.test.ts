import { describe, expect, it } from 'vitest';
import { ActiveClock, clampShip, relativeDrag, steer } from './flight';

describe('active flight clock', () => {
  it('excludes pause time and keeps background pause after explicit pause closes', () => {
    let now = 0;
    const clock = new ActiveClock(() => now);
    now = 1000;
    clock.setPaused('menu', true);
    now = 2000;
    clock.setPaused('background', true);
    clock.setPaused('menu', false);
    now = 6000;
    expect(clock.tick()).toBe(1000);
    expect(clock.paused).toBe(true);
    clock.setPaused('background', false);
    now = 7000;
    expect(clock.tick()).toBe(2000);
  });

  it('handles repeated reason updates without accidentally resuming', () => {
    let now = 0;
    const clock = new ActiveClock(() => now);
    clock.setPaused('focus', true);
    clock.setPaused('focus', true);
    now = 3000;
    clock.setPaused('focus', false);
    now = 3500;
    expect(clock.tick()).toBe(500);
  });
});

describe('flight controls', () => {
  it('normalizes diagonal steering to the same speed as straight steering', () => {
    const start = { x: 360, y: 900 };
    const straight = steer(start, { x: 1, y: 0 }, 0.1);
    const diagonal = steer(start, { x: 1, y: 1 }, 0.1);
    expect(Math.hypot(diagonal.x - start.x, diagonal.y - start.y)).toBeCloseTo(straight.x - start.x);
  });

  it('moves relative to drag delta rather than teleporting to a finger', () => {
    expect(relativeDrag({ x: 360, y: 900 }, { x: 100, y: 600 }, { x: 140, y: 620 }))
      .toEqual({ x: 400, y: 920 });
  });

  it('keeps both input modes within the lower play region', () => {
    expect(clampShip({ x: -100, y: 3000 })).toEqual({ x: 48, y: 1170 });
    expect(relativeDrag({ x: 360, y: 900 }, { x: 0, y: 0 }, { x: 10000, y: -10000 }))
      .toEqual({ x: 672, y: 720 });
  });
});
