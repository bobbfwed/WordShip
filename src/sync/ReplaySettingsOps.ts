import { compareSyncOrder, type SyncRecord } from './types';

export type SettingsProjection = { values: Record<string, unknown>; conflicts: Array<{ field: string; records: SyncRecord[] }> };

/** Replay field-level settings edits; operation order is logicalTime, deviceId, then ID. */
export function replaySettingsOps(records: readonly SyncRecord[]): SettingsProjection {
  const values: Record<string, unknown> = {}, history = new Map<string, SyncRecord[]>();
  for (const record of records.filter(entry => entry.kind === 'settingsOps').slice().sort(compareSyncOrder)) {
    const field = record.payload.field;
    if (typeof field !== 'string' || !field) continue;
    values[field] = record.payload.value;
    const list = history.get(field) ?? []; list.push(record); history.set(field, list);
  }
  const conflicts = [...history.entries()].flatMap(([field, records]) =>
    new Set(records.map(record => JSON.stringify(record.payload.value))).size > 1 ? [{ field, records }] : []);
  return { values, conflicts };
}
