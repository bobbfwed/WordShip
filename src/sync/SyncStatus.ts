export type SyncLifecycleStatus = 'unconfigured' | 'signedOut' | 'offline' | 'unavailable' | 'syncing' | 'pending' | 'waiting' | 'synced' | 'attention';
export type SyncEngineStatus = {
  status: SyncLifecycleStatus;
  pending: number;
  lastSyncedAt?: string;
  error?: string;
};

export const initialSyncEngineStatus: SyncEngineStatus = { status: 'unconfigured', pending: 0 };

export function syncStatusLabel(status: SyncEngineStatus): string {
  if (status.status === 'offline') return status.pending ? `Saved offline · ${status.pending} changes waiting` : 'Saved offline';
  if (status.status === 'unavailable') return `Sync unavailable · changes saved on this device${status.pending ? ` · ${status.pending} waiting` : ''}`;
  if (status.status === 'attention') return 'Sync needs attention';
  if (status.status === 'waiting') return 'Uploads saved · downloads apply when you return to hangar';
  if (status.status === 'pending') return `${status.pending} changes waiting to upload`;
  if (status.status === 'syncing') return 'Syncing…';
  if (status.status === 'synced') return 'Synced';
  return 'Sign in to sync';
}
