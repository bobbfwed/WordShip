import defaults from '../../default-config.json';

export type FinalBattleStage = 'waves' | 'boss' | 'collect' | 'complete';
export const finalBattleTiming = defaults.gameplay.finalBattle;

/** Uses mission active time so backgrounding, explicit pauses and rescue freeze the finale. */
export class FinalBattle {
  private startedAt: number | null = null;
  private bossDefeatedAt: number | null = null;
  start(now: number): void { if (this.startedAt === null) this.startedAt = now; }
  elapsed(now: number): number { return this.startedAt === null ? 0 : Math.max(0, now - this.startedAt); }
  defeatBoss(now: number): void {
    if (this.startedAt !== null && this.elapsed(now) >= finalBattleTiming.bossArrivalMs && this.bossDefeatedAt === null)
      this.bossDefeatedAt = now;
  }
  stage(now: number): FinalBattleStage {
    if (this.bossDefeatedAt !== null) return now >= Math.max(this.startedAt! + finalBattleTiming.minimumBattleMs,
      this.bossDefeatedAt + finalBattleTiming.collectionMs) ? 'complete' : 'collect';
    return this.elapsed(now) >= finalBattleTiming.bossArrivalMs ? 'boss' : 'waves';
  }
}
