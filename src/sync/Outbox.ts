import { canonicalSyncRecord, validateSyncRecord, type SyncRecord } from './types';

export type OutboxStore = {
  add(record: SyncRecord): Promise<void>;
  get(id: string): Promise<SyncRecord | undefined>;
  pending(ownerUid: string, limit: number): Promise<SyncRecord[]>;
  acknowledge(ownerUid: string, ids: readonly string[]): Promise<void>;
  status(ownerUid: string): Promise<{ pending: number; lastSyncedAt?: string }>;
};

/** Durable transport facade. It never acknowledges an entry before the remote confirms its exact immutable payload. */
export class Outbox {
  constructor(private readonly store: OutboxStore) {}

  async add(record: SyncRecord): Promise<void> {
    validateSyncRecord(record);
    const existing = await this.store.get(record.id);
    if (existing && canonicalSyncRecord(existing) !== canonicalSyncRecord(record)) throw new Error(`Outbox ID collision: ${record.id}`);
    if (!existing) await this.store.add(record);
  }

  async pending(ownerUid: string, limit = 50): Promise<SyncRecord[]> {
    if (!Number.isInteger(limit) || limit < 1 || limit > 500) throw new Error('Outbox batch size must be from 1 to 500.');
    const records = await this.store.pending(ownerUid, limit);
    records.forEach(validateSyncRecord);
    if (records.some(record => record.ownerUid !== ownerUid)) throw new Error('Outbox owner does not match the active account.');
    return records;
  }

  async acknowledge(ownerUid: string, ids: readonly string[]): Promise<void> { await this.store.acknowledge(ownerUid, ids); }
  async status(ownerUid: string) { return this.store.status(ownerUid); }
}
