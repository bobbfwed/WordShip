import { expect, it } from 'vitest';
import { PlayTimeTracker, type PlayTimeState } from './playTime';
import type { PlayLog } from '../learning/records';

it('accounts exactly for transitions, hidden time, fractional seconds and profile boundaries', () => {
  let now = 0; const tracker = new PlayTimeTracker(() => now, () => new Date(now).toISOString());
  const base: PlayTimeState = { profileId: 'first', playSessionId: 'tab', activity: 'menu', missionCount: 0 }, deltas: PlayLog[] = [];
  deltas.push(...tracker.transition(base)); now = 123.5;
  deltas.push(...tracker.transition({ ...base, activity: 'mission', missionCount: 1 })); now = 623.5;
  deltas.push(...tracker.setVisible(false)); now = 1623.5; deltas.push(...tracker.setVisible(true));
  now = 2023.5; deltas.push(...tracker.transition({ ...base, activity: 'salvage', missionCount: 1 }));
  now = 2523.5; deltas.push(...tracker.transition({ ...base, profileId: 'second', playSessionId: 'new' }));
  now = 2600; deltas.push(...tracker.close());
  const first = deltas.filter(log => log.profileId === 'first');
  expect(first.reduce((total, log) => total + log.menuDurationMs, 0)).toBe(123.5);
  expect(first.reduce((total, log) => total + log.missionDurationMs, 0)).toBe(900);
  expect(first.reduce((total, log) => total + (log.salvageDurationMs ?? 0), 0)).toBe(500);
  expect(first.at(-1)?.endedAt).not.toBeNull(); expect(deltas.at(-1)?.menuDurationMs).toBe(76.5);
  expect(tracker.tick()).toEqual([]);
});

it('counts the first interval and closes the old session before starting a fresh one', () => {
  let now = 0; const tracker = new PlayTimeTracker(() => now, () => new Date(now).toISOString());
  tracker.transition({ profileId: 'pilot', playSessionId: 'old', activity: 'menu', missionCount: 0 });
  now = 1000; expect(tracker.tick()[0].menuDurationMs).toBe(1000);
  now = 1100; const logs = tracker.transition({ profileId: 'pilot', playSessionId: 'fresh', activity: 'menu', missionCount: 0 });
  expect(logs[0].menuDurationMs).toBe(100); expect(logs[0].endedAt).not.toBeNull(); expect(logs[1].menuDurationMs).toBe(0);
});

it('charges child activity on entry to Parent and excludes all time until leaving', () => {
  let now = 0; const tracker = new PlayTimeTracker(() => now, () => new Date(now).toISOString());
  const child: PlayTimeState = { profileId: 'pilot', playSessionId: 'tab', activity: 'menu', missionCount: 0 };
  tracker.transition(child);
  now = 400; expect(tracker.transition({ ...child, activity: 'parent' }).map(log => log.menuDurationMs)).toEqual([400]);
  now = 1500; expect(tracker.tick()).toEqual([]);
  expect(tracker.setVisible(false)).toEqual([]); now = 2500;
  expect(tracker.setVisible(true)).toEqual([]);
  const resumed = tracker.transition({ ...child, activity: 'menu' });
  expect(resumed).toEqual([]);
  now = 2700; expect(tracker.tick()[0].menuDurationMs).toBe(200);
});
