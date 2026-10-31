import { describe, expect, it } from 'vitest';
import { FinalBattle, finalBattleTiming as timing } from './finalBattle';

describe('final battle completion', () => {
  it('renews the fight before the boss and never completes just because the ordinary burst timer or a minute passed', () => {
    const battle = new FinalBattle(); battle.start(1000);
    expect(battle.stage(5000)).toBe('waves');
    expect(battle.stage(1000 + timing.bossArrivalMs)).toBe('boss');
    expect(battle.stage(181000)).toBe('boss');
  });
  it('ignores premature defeat and grants the full collection interval after a late boss kill', () => {
    const battle = new FinalBattle(); battle.start(0); battle.defeatBoss(2000);
    expect(battle.stage(100000)).toBe('boss');
    battle.defeatBoss(100000);
    expect(battle.stage(100000 + timing.collectionMs - 1)).toBe('collect');
    expect(battle.stage(100000 + timing.collectionMs)).toBe('complete');
    battle.defeatBoss(200000); // Duplicate notifications never extend the collection window.
    expect(battle.stage(200000)).toBe('complete');
  });
});
