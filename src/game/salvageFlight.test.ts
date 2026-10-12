import { expect, it } from 'vitest';
import { SalvageFlight } from './salvageFlight';

it('requires a projectile collision, freezes paused play, and awards a destroyed alien once', () => {
  const flight = new SalvageFlight(() => .5), alien = flight.aliens[0], originalId = alien.id;
  alien.x = 360; alien.y = 900;
  expect(flight.update(.05, { x: 360, y: 1030 }, 'pulse', false)).toEqual([]);
  const position = alien.y; expect(flight.update(0, { x: 360, y: 1030 }, 'pulse', true)).toEqual([]); expect(alien.y).toBe(position);
  const awards: string[] = [];
  for (let i = 0; i < 5; i++) awards.push(...flight.update(.05, { x: 360, y: 1030 }, 'pulse', true));
  expect(awards.filter(id => id === originalId)).toHaveLength(1); expect(alien.id).not.toBe(originalId);
});
it('fires the equipped single, twin and broad beam patterns', () => {
  for (const weapon of ['pulse', 'twin', 'prism'] as const) {
    const flight = new SalvageFlight(); flight.update(.01, { x: 360, y: 1030 }, weapon, true);
    expect(flight.shots.map(shot => shot.x)).toEqual(weapon === 'twin' ? [338, 382] : [360]);
    expect(flight.shots[0].width).toBe(weapon === 'prism' ? 16 : 4);
  }
});
