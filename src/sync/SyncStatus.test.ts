import { describe, expect, it } from 'vitest';
import { syncStatusLabel } from './SyncStatus';

describe('cloud status wording', () => {
  it('distinguishes online backlog, deferred downloads and an unavailable connection from offline', () => {
    expect(syncStatusLabel({ status: 'pending', pending: 3 })).toBe('3 changes waiting to upload');
    expect(syncStatusLabel({ status: 'waiting', pending: 0 })).toBe('Uploads saved · downloads apply when you return to hangar');
    expect(syncStatusLabel({ status: 'unavailable', pending: 3 })).toBe('Sync unavailable · changes saved on this device · 3 waiting');
    expect(syncStatusLabel({ status: 'offline', pending: 3 })).toBe('Saved offline · 3 changes waiting');
    expect(syncStatusLabel({ status: 'synced', pending: 0 })).toBe('Synced');
  });
});
