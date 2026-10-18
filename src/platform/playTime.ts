import type { PlayLog } from '../learning/records';

export type PlayTimeState = { profileId: string; playSessionId: string; activity: 'menu' | 'mission' | 'salvage' | 'parent'; missionCount: number };
// Capture deltas synchronously at every boundary; persistence may complete later.
export class PlayTimeTracker {
  private state?: PlayTimeState;
  private startedAt = '';
  private last = 0;
  private visible = true;
  constructor(private readonly now = () => performance.now(), private readonly calendar = () => new Date().toISOString()) {}

  transition(next: PlayTimeState): PlayLog[] {
    const changed = this.state && (this.state.profileId !== next.profileId || this.state.playSessionId !== next.playSessionId);
    const activityChanged = this.state && this.state.activity !== next.activity;
    const deltas = this.capture(Boolean(changed));
    if (!this.state || changed || activityChanged) { this.startedAt = this.calendar(); this.last = this.now(); }
    this.state = next;
    if (changed || (!deltas.length && !activityChanged)) deltas.push(...this.capture());
    return deltas;
  }
  tick(): PlayLog[] { return this.capture(); }
  setVisible(visible: boolean): PlayLog[] { const deltas = this.capture(); this.visible = visible; return deltas; }
  close(): PlayLog[] { const deltas = this.capture(true); this.state = undefined; return deltas; }
  private capture(close = false): PlayLog[] {
    if (!this.state || this.state.activity === 'parent') return [];
    const now = this.now(), stamp = this.calendar(), elapsed = this.visible ? Math.max(0, now - this.last) : 0;
    this.last = now;
    return [{ id: JSON.stringify([this.state.profileId, this.state.playSessionId]), profileId: this.state.profileId,
      playSessionId: this.state.playSessionId, startedAt: this.startedAt, updatedAt: stamp, endedAt: close ? stamp : null,
      missionCount: this.state.missionCount, menuDurationMs: this.state.activity === 'menu' ? elapsed : 0,
      missionDurationMs: this.state.activity === 'mission' ? elapsed : 0, salvageDurationMs: this.state.activity === 'salvage' ? elapsed : 0 }];
  }
}
