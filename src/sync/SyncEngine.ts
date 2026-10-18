import { validateSyncRecord, type SyncRecord, type SyncStatus } from './types';
import { SyncReceiveDeferredError, type RemoteStore } from './FirebaseRemoteStore';
import { initialSyncEngineStatus, type SyncEngineStatus } from './SyncStatus';

export interface SyncRepositoryPort {
  syncBootstrap?(): Promise<void>;
  syncPending(ownerUid: string, limit?: number): Promise<SyncRecord[]>;
  syncAcknowledge(ownerUid: string, ids: string[]): Promise<void>;
  syncReceive(ownerUid: string, records: SyncRecord[]): Promise<void | number>;
  syncStatus(ownerUid: string): Promise<SyncStatus>;
  syncMarkComplete(ownerUid?: string): Promise<void>;
}

export type SyncEngineOptions = {
  ownerUid: string;
  repository: SyncRepositoryPort;
  remote: RemoteStore;
  isSafeToReceive: () => boolean;
  onReceived?: (records: SyncRecord[]) => void | Promise<void>;
  onStatus?: (status: SyncEngineStatus) => void;
  online?: () => boolean;
  visible?: () => boolean;
  now?: () => Date;
  random?: () => number;
  maxUploadRecords?: number;
  debounceMs?: number;
  pollMs?: number;
};

const tabLocks = new Map<string, Promise<void>>();
const RETRY_BASE_MS = 2_000;
const RETRY_MAX_MS = 5 * 60_000;
const MAX_ATTEMPTS = 8;

async function withTabMutex<T>(key: string, work: () => Promise<T>): Promise<T> {
  const previous = tabLocks.get(key) ?? Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const tail = previous.catch(() => {}).then(() => gate);
  tabLocks.set(key, tail);
  await previous.catch(() => {});
  try { return await work(); }
  finally { release(); if (tabLocks.get(key) === tail) tabLocks.delete(key); }
}

async function withUploadLock<T>(key: string, work: () => Promise<T>): Promise<T | undefined> {
  if (typeof navigator !== 'undefined' && navigator.locks) {
    return navigator.locks.request(key, { mode: 'exclusive', ifAvailable: true }, lock => lock ? work() : undefined);
  }
  return withTabMutex(key, work);
}

function errorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) return String((error as { code: unknown }).code);
  return '';
}
function isDurableError(error: unknown): boolean {
  return errorCode(error) === 'integrity-collision'
    || ['permission-denied', 'invalid-argument', 'failed-precondition', 'unauthenticated'].some(code => errorCode(error).endsWith(code))
    || /conflict|collision|malformed|different account|different child|invalid .*payload|invalid sync record|invalid sync envelope/i.test(message(error));
}
function message(error: unknown): string { return error instanceof Error ? error.message : 'Cloud sync could not finish.'; }

/** Cancellable, account-scoped sync coordinator. Every network pass is bounded for uploads. */
export class SyncEngine {
  private state: SyncEngineStatus = initialSyncEngineStatus;
  private readonly listeners = new Set<(status: SyncEngineStatus) => void>();
  private controller?: AbortController;
  private debounceTimer?: ReturnType<typeof setTimeout>;
  private retryTimer?: ReturnType<typeof setTimeout>;
  private pollTimer?: ReturnType<typeof setInterval>;
  private started = false;
  private stopped = false;
  private running = false;
  private syncAgain = false;
  private attempts = 0;
  private waitingForSafeReceive = false;
  private haltedForAttention = false;
  private retriesExhausted = false;

  constructor(private readonly options: SyncEngineOptions) {
    if (!options.ownerUid) throw new Error('SyncEngine requires a Firebase owner UID.');
  }

  getStatus(): SyncEngineStatus { return this.state; }
  subscribe(listener: (status: SyncEngineStatus) => void): () => void {
    this.listeners.add(listener); listener(this.state);
    return () => this.listeners.delete(listener);
  }
  private publish(status: SyncEngineStatus): void {
    if (this.stopped) return;
    this.state = status;
    this.options.onStatus?.(status);
    for (const listener of this.listeners) listener(status);
  }

  start(): void {
    if (this.started || this.stopped) return;
    this.started = true;
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.handleOnline);
      window.addEventListener('visibilitychange', this.handleVisibility);
    }
    this.pollTimer = setInterval(() => this.requestSync(), this.options.pollMs ?? 60_000);
    void this.bootstrapAndSync();
  }

  private readonly handleOnline = (): void => { if (!this.haltedForAttention && !this.retriesExhausted) this.requestSync(); };
  private readonly handleVisibility = (): void => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') this.requestSync();
  };

  private async bootstrapAndSync(): Promise<void> {
    try { await this.options.repository.syncBootstrap?.(); }
    catch (error) { this.publish({ ...this.state, status: 'attention', error: message(error) }); return; }
    this.requestSync(0);
  }

  requestSync(delay = this.options.debounceMs ?? 650): void {
    if (this.stopped) return;
    if (this.haltedForAttention || this.retriesExhausted) return;
    if (this.waitingForSafeReceive && this.options.isSafeToReceive()) { this.waitingForSafeReceive = false; }
    if (this.retryTimer) return; // Honor backoff even if connectivity/visibility fires repeatedly.
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => { this.debounceTimer = undefined; void this.runPass(); }, delay);
  }

  async syncNow(): Promise<void> {
    if (this.debounceTimer) { clearTimeout(this.debounceTimer); this.debounceTimer = undefined; }
    if (this.retryTimer) { clearTimeout(this.retryTimer); this.retryTimer = undefined; this.attempts = 0; }
    this.haltedForAttention = false;
    this.retriesExhausted = false;
    await this.runPass();
  }

  private async runPass(): Promise<void> {
    if (this.stopped) return;
    if (this.running) { this.syncAgain = true; return; }
    if (this.options.online?.() === false || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      const local = await this.readLocalStatus();
      this.publish({ status: 'offline', ...local }); return;
    }
    this.running = true;
    this.controller = new AbortController();
    const signal = this.controller.signal;
    try {
      const local = await this.readLocalStatus();
      this.publish({ status: 'syncing', ...local });
      const bounded = await this.uploadPending(signal);
      if (signal.aborted) return;
      let inboundConfirmed = false;
      if (this.options.isSafeToReceive()) {
        await this.options.remote.scan(this.options.ownerUid, signal, async page => {
          if (signal.aborted || page.length === 0) return;
          for (const record of page) {
            validateSyncRecord(record);
            if (record.ownerUid !== this.options.ownerUid) throw new Error('Remote record belongs to a different account.');
          }
          if (!this.options.isSafeToReceive()) throw new SyncReceiveDeferredError();
          const locked = await this.withPlayLock(async () => {
            if (!this.options.isSafeToReceive()) throw new SyncReceiveDeferredError();
            return this.options.repository.syncReceive(this.options.ownerUid, page);
          });
          if (signal.aborted) return;
          if (locked.value !== 0) await this.options.onReceived?.(page);
        });
        this.waitingForSafeReceive = false;
        inboundConfirmed = true;
      } else this.waitingForSafeReceive = true;
      if (signal.aborted) return;
      if (inboundConfirmed) await this.options.repository.syncMarkComplete(this.options.ownerUid);
      const finalStatus = await this.options.repository.syncStatus(this.options.ownerUid);
      this.attempts = 0;
      this.publish({ status: finalStatus.pending > 0 ? 'pending' : !inboundConfirmed ? 'waiting' : 'synced', ...finalStatus });
      // More than one upload chunk is drained in separately bounded passes.
      if (bounded >= (this.options.maxUploadRecords ?? 50)) this.requestSync(1_200);
    } catch (error) {
      if (signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) return;
      const local = await this.readLocalStatus().catch(() => ({ pending: this.state.pending, lastSyncedAt: this.state.lastSyncedAt }));
      if (error instanceof SyncReceiveDeferredError) {
        this.waitingForSafeReceive = true;
        this.publish({ status: local.pending > 0 ? 'pending' : 'waiting', ...local });
        return;
      }
      if (isDurableError(error)) {
        this.attempts = 0;
        this.haltedForAttention = true;
        this.publish({ status: 'attention', ...local, error: message(error) });
      } else {
        this.attempts++;
        const actuallyOffline = this.options.online?.() === false || (typeof navigator !== 'undefined' && navigator.onLine === false);
        this.publish({ status: actuallyOffline ? 'offline' : 'unavailable', ...local, error: message(error) });
        if (this.attempts <= MAX_ATTEMPTS) {
          const exponential = Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** (this.attempts - 1));
          const jitter = 0.75 + (this.options.random ?? Math.random)() * 0.5;
          this.retryTimer = setTimeout(() => { this.retryTimer = undefined; void this.runPass(); }, Math.round(exponential * jitter));
        } else this.retriesExhausted = true;
      }
    } finally {
      this.running = false;
      this.controller = undefined;
      // A manual/foreground request made during an existing pass must not be
      // discarded. Coalesce it into one follow-up, preserving error backoff.
      const repeat = this.syncAgain;
      this.syncAgain = false;
      if (repeat && !this.stopped && !this.retryTimer && !this.haltedForAttention && !this.retriesExhausted) void this.runPass();
    }
  }

  private async readLocalStatus(): Promise<SyncStatus> {
    return this.options.repository.syncStatus(this.options.ownerUid);
  }

  private async uploadPending(signal: AbortSignal): Promise<number> {
    const key = `wordship-sync-upload:${this.options.ownerUid}`;
    const result = await withUploadLock(key, async () => {
      const records = await this.options.repository.syncPending(this.options.ownerUid, this.options.maxUploadRecords ?? 50);
      let acknowledged = 0;
      for (const record of records) {
        if (signal.aborted) break;
        validateSyncRecord(record);
        if (record.ownerUid !== this.options.ownerUid) throw new Error('Queued record belongs to a different account.');
        await this.options.remote.upload(record, signal);
        if (signal.aborted) break;
        // Keep confirmed progress even if a later request in this batch stalls.
        await this.options.repository.syncAcknowledge(this.options.ownerUid, [record.id]);
        acknowledged++;
        const local = await this.readLocalStatus();
        this.publish({ status: 'syncing', ...local });
      }
      return acknowledged;
    });
    return result ?? 0;
  }

  private async withPlayLock<T>(action: () => Promise<T>): Promise<{ acquired: true; value: T }> {
    if (typeof navigator !== 'undefined' && navigator.locks) {
      const result = await navigator.locks.request('wordship-play', { mode: 'exclusive', ifAvailable: true }, async lock => {
        return lock ? { acquired: true as const, value: await action() } : null;
      });
      if (!result) throw new SyncReceiveDeferredError();
      return result;
    }
    if (!this.options.isSafeToReceive()) throw new SyncReceiveDeferredError();
    return { acquired: true, value: await action() };
  }

  stop(): void {
    if (this.stopped) return;
    this.stopped = true;
    this.controller?.abort();
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.pollTimer) clearInterval(this.pollTimer);
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleOnline);
      window.removeEventListener('visibilitychange', this.handleVisibility);
    }
    this.listeners.clear();
  }
}
