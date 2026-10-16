/** Consume a monotonic combat-only damage signal exactly once. */
export function consumeCombatDamage(current: number, previous: number): { changed: boolean; previous: number } {
  if (!Number.isSafeInteger(current) || current < 0) return { changed: false, previous };
  return { changed: current > previous, previous: Math.max(previous, current) };
}

/** Camera shake is restricted to the resolved combat phase and explicit preference. */
export function shouldShakeForCombatDamage(phase: string, enabled: boolean, reducedEffects: boolean): boolean {
  return phase === 'burst' && enabled && !reducedEffects;
}
