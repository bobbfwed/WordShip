import { canonicalSyncRecord, compareSyncOrder, type SyncRecord } from './types';

export type ProgressMerge = { records: SyncRecord[]; adventureStars: number; salvage: number };

/** Union immutable facts by kind and ID; same-ID payload disagreement is an integrity error. */
export function mergeProgress(...batches: readonly SyncRecord[][]): ProgressMerge {
  const byId = new Map<string, SyncRecord>();
  for (const record of batches.flat()) {
    const key = `${record.kind}:${record.id}`;
    const previous = byId.get(key);
    if (previous && canonicalSyncRecord(previous) !== canonicalSyncRecord(record)) throw new Error(`Conflicting immutable sync record ${key}.`);
    byId.set(key, record);
  }
  const records = [...byId.values()].sort(compareSyncOrder);
  const balances = { stars: 0, salvage: 0 };
  for (const record of records) {
    if (record.kind === 'rewardGrants') balances.stars += validCount((record.payload.grant as Record<string, unknown> | undefined)?.stars);
    else if (record.kind === 'salvageAwards') balances.salvage += validCount((record.payload.award as Record<string, unknown> | undefined)?.amount ?? 1);
    else if (record.kind === 'collectionOps') {
      const track = record.payload.track;
      if (track !== 'stars' && track !== 'salvage') continue;
      if (record.payload.action === 'reset') balances[track] = 0;
      else if (record.payload.action === 'set' && Number.isSafeInteger(record.payload.value)) balances[track] = Math.max(0, record.payload.value as number);
      else if (Number.isSafeInteger(record.payload.delta)) balances[track] = Math.max(0, balances[track] + (record.payload.delta as number));
    }
  }
  const adventureStars = Math.max(0, balances.stars);
  const salvage = Math.max(0, balances.salvage);
  return { records, adventureStars, salvage };
}

function validCount(value: unknown): number { return Number.isSafeInteger(value) && (value as number) > 0 ? value as number : 0; }
