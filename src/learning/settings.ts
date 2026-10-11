import defaults from '../../default-config.json';

export const MISSION_MINUTES = [1, 2, 3, 4, 5] as const;

export function getMissionMinutes(value?: number): number {
  return MISSION_MINUTES.some(minutes => minutes === value) ? value! : defaults.mission.activeDurationMs / 60000;
}
