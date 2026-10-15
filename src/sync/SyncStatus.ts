export type SyncLifecycleStatus = 'unconfigured' | 'signedOut' | 'offline' | 'syncing' | 'synced' | 'attention';
export type SyncEngineStatus = {
  status: SyncLifecycleStatus;
  pending: number;
  lastSyncedAt?: string;
  error?: string;
};

export const initialSyncEngineStatus: SyncEngineStatus = { status: 'unconfigured', pending: 0 };
