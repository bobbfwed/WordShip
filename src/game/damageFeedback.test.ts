import { describe, expect, it } from 'vitest';
import { consumeCombatDamage, shouldShakeForCombatDamage } from './damageFeedback';

describe('combat damage feedback', () => {
  it('consumes each monotonic enemy damage signal once and ignores unchanged values', () => {
    expect(consumeCombatDamage(0, 0)).toEqual({ changed: false, previous: 0 });
    expect(consumeCombatDamage(1, 0)).toEqual({ changed: true, previous: 1 });
    expect(consumeCombatDamage(1, 1)).toEqual({ changed: false, previous: 1 });
    expect(consumeCombatDamage(2, 1)).toEqual({ changed: true, previous: 2 });
  });

  it('limits camera shake to enabled, non-reduced resolved combat', () => {
    expect(shouldShakeForCombatDamage('burst', true, false)).toBe(true);
    expect(shouldShakeForCombatDamage('choice', true, false)).toBe(false);
    expect(shouldShakeForCombatDamage('rescue', true, false)).toBe(false);
    expect(shouldShakeForCombatDamage('burst', false, false)).toBe(false);
    expect(shouldShakeForCombatDamage('burst', true, true)).toBe(false);
  });
});
