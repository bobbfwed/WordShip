import { compareSyncOrder, type SyncRecord } from './types';

export type SyncConflict = { scope: string; field: string; records: SyncRecord[]; selected: SyncRecord };

/** Shared deterministic ordering for contradictory parent edits; all alternatives remain in the returned history. */
export function resolveConflicts(records: readonly SyncRecord[]): SyncConflict[] {
  const edits = records.filter(record => record.kind === 'settingsOps' || record.kind === 'loadoutOps'
    || record.kind === 'wordOps' && ['set', 'archive', 'reactivate'].includes(String(record.payload.action)));
  const groups = new Map<string, SyncRecord[]>();
  for (const record of edits) {
    const field = record.kind === 'wordOps'
      ? `${String(record.payload.wordKey ?? '')}:${String(record.payload.field ?? record.payload.action ?? '')}`
      : record.kind === 'loadoutOps' ? String(record.payload.slot ?? '') : String(record.payload.field ?? '');
    const scope = record.kind === 'wordOps' ? 'word' : record.kind;
    const key = `${scope}\u0000${String(record.payload.wordKey ?? '')}\u0000${field}`;
    const list = groups.get(key) ?? []; list.push(record); groups.set(key, list);
  }
  return [...groups.entries()].flatMap(([key, group]) => {
    const values = new Set(group.map(record => JSON.stringify(record.payload.value ?? record.payload.word ?? record.payload.action)));
    if (values.size < 2) return [];
    const ordered = group.slice().sort(compareSyncOrder), [scope, , field] = key.split('\u0000');
    return [{ scope, field, records: ordered, selected: ordered[ordered.length - 1] }];
  });
}
