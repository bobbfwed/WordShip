import { describe, expect, it, vi } from 'vitest';
import { SyncEngine, type SyncRepositoryPort } from './SyncEngine';
import type { RemoteStore } from './FirebaseRemoteStore';
import type { SyncRecord, SyncStatus } from './types';

const uid = 'owner-a';
const record: SyncRecord = {
  schemaVersion: 1, ownerUid: uid, playerId: 'primary', deviceId: 'device-a', id: 'practice-1',
  deviceSequence: 1, logicalTime: 1, clientCreatedAt: '2026-10-14T12:00:00.000Z', kind: 'practiceEvents',
  payload: { event: {
    eventId: 'practice-1', deviceId: 'device-a', sessionId: 'session-1', promptId: 'prompt-1', contentId: 'word-1',
    subject: 'words', phase: 'recognition', attemptIndex: 0, choice: 'word-1', firstChoice: true, priorHelp: false,
    replayCount: 0, inputMode: 'keyboard', outcome: 'independent_correct', timestamp: '2026-10-14T12:00:00.000Z', activeMs: 0,
  } },
};

class FakeRepository implements SyncRepositoryPort {
  pending: SyncRecord[] = [record];
  received: SyncRecord[] = [];
  completed = 0;
  async syncBootstrap(): Promise<void> {}
  async syncPending(ownerUid: string, limit?: number): Promise<SyncRecord[]> {
    if (ownerUid !== uid) throw new Error('wrong owner namespace');
    return limit === undefined ? [...this.pending] : this.pending.slice(0, limit);
  }
  async syncAcknowledge(ownerUid: string, ids: string[]): Promise<void> {
    if (ownerUid !== uid) throw new Error('wrong owner namespace');
    this.pending = this.pending.filter(item => !ids.includes(item.id));
  }
  async syncReceive(ownerUid: string, records: SyncRecord[]): Promise<number> {
    if (ownerUid !== uid) throw new Error('wrong owner namespace');
    const known = new Set(this.received.map(item => item.id));
    const added = records.filter(item => !known.has(item.id));
    this.received.push(...added);
    return added.length;
  }
  async syncStatus(ownerUid: string): Promise<SyncStatus> {
    if (ownerUid !== uid) throw new Error('wrong owner namespace');
    return { pending: this.pending.length };
  }
  async syncMarkComplete(): Promise<void> { this.completed++; }
}

function makeEngine(repository: FakeRepository, remote: RemoteStore, safe = () => true) {
  return new SyncEngine({ ownerUid: uid, repository, remote, isSafeToReceive: safe, random: () => 0.5 });
}

describe('SyncEngine transport boundaries', () => {
  it('acknowledges only after the remote store confirms the immutable write', async () => {
    const repository = new FakeRepository();
    let fail = true;
    const remote: RemoteStore = {
      upload: async () => { if (fail) throw new Error('network unavailable'); },
      scan: async () => {},
    };
    const engine = makeEngine(repository, remote);
    await engine.syncNow();
    expect(repository.pending).toHaveLength(1);
    expect(engine.getStatus().pending).toBe(1);
    expect(engine.getStatus().status).toBe('unavailable');

    fail = false;
    await engine.syncNow();
    expect(repository.pending).toHaveLength(0);
    expect(engine.getStatus().status).toBe('synced');
    engine.stop();
  });

  it('cancels an account-scoped upload without acknowledging it on sign-out', async () => {
    const repository = new FakeRepository();
    let uploadStarted!: () => void;
    const started = new Promise<void>(resolve => { uploadStarted = resolve; });
    const remote: RemoteStore = {
      upload: (_item, signal) => new Promise((_resolve, reject) => {
        uploadStarted();
        signal.addEventListener('abort', () => reject(new DOMException('cancelled', 'AbortError')), { once: true });
      }),
      scan: async () => {},
    };
    const engine = makeEngine(repository, remote);
    const pass = engine.syncNow();
    await started;
    engine.stop();
    await pass;
    expect(repository.pending).toHaveLength(1);
    expect(repository.received).toHaveLength(0);
  });

  it('retains acknowledged uploads and updates the pending count if the next write stalls', async () => {
    const repository = new FakeRepository();
    repository.pending.push({ ...record, id: 'practice-2', deviceSequence: 2 });
    let stalled = true;
    const uploaded: string[] = [];
    const remote: RemoteStore = {
      upload: async item => {
        uploaded.push(item.id);
        if (stalled && item.id === 'practice-2') {
          const error = new Error('Cloud sync did not respond. Progress is saved on this device.');
          Object.assign(error, { code: 'firebase-request-timeout' });
          throw error;
        }
      },
      scan: async () => {},
    };
    const engine = makeEngine(repository, remote);
    const counts: number[] = [];
    engine.subscribe(status => { if (status.status === 'syncing') counts.push(status.pending); });
    await engine.syncNow();
    expect(repository.pending.map(item => item.id)).toEqual(['practice-2']);
    expect(engine.getStatus()).toMatchObject({ status: 'unavailable', pending: 1 });
    expect(counts).toContain(1);
    expect(repository.completed).toBe(0);
    stalled = false;
    await engine.syncNow();
    expect(uploaded).toEqual(['practice-1', 'practice-2', 'practice-2']);
    expect(engine.getStatus()).toMatchObject({ status: 'synced', pending: 0 });
    engine.stop();
  });

  it('coalesces a manual sync during an upload into a follow-up for newly queued records', async () => {
    const repository = new FakeRepository();
    let release!: () => void, started!: () => void;
    const entered = new Promise<void>(resolve => { started = resolve; });
    const gate = new Promise<void>(resolve => { release = resolve; });
    const uploads: string[] = [];
    const remote: RemoteStore = {
      upload: async item => {
        uploads.push(item.id);
        if (item.id === record.id) { started(); await gate; }
      },
      scan: async () => {},
    };
    const engine = makeEngine(repository, remote);
    const first = engine.syncNow();
    await entered;
    repository.pending.push({ ...record, id: 'practice-2', deviceSequence: 2 });
    await engine.syncNow();
    release();
    await first;
    await vi.waitFor(() => expect(engine.getStatus()).toMatchObject({ status: 'synced', pending: 0 }));
    expect(uploads).toEqual(['practice-1', 'practice-2']);
    expect(repository.completed).toBe(2);
    engine.stop();
  });

  it('defers inbound pages during missions without marking inbound sync complete', async () => {
    const repository = new FakeRepository();
    let safe = false;
    let completedScan = false;
    const remote: RemoteStore = {
      upload: async () => {},
      scan: async (_owner, _signal, receivePage) => {
        await receivePage([record]);
        completedScan = true;
      },
    };
    const engine = makeEngine(repository, remote, () => safe);
    await engine.syncNow();
    expect(repository.received).toHaveLength(0);
    expect(repository.completed).toBe(0);
    expect(completedScan).toBe(false);
    expect(engine.getStatus().status).toBe('waiting');

    safe = true;
    await engine.syncNow();
    expect(repository.received).toEqual([record]);
    expect(repository.completed).toBe(1);
    engine.stop();
  });

  it('keeps online upload backlog distinct from offline saves', async () => {
    const backlogRecord = { ...record, id: 'practice-2', deviceSequence: 2 };
    const repository = new FakeRepository();
    repository.pending.push(backlogRecord);
    const remote: RemoteStore = { upload: async () => {}, scan: async () => {} };
    const engine = new SyncEngine({ ownerUid: uid, repository, remote, isSafeToReceive: () => true, maxUploadRecords: 1 });
    // One record remains after this bounded pass.
    await engine.syncNow();
    expect(engine.getStatus().status).toBe('pending');
    expect(engine.getStatus().pending).toBe(1);
    engine.stop();
  });

  it('reports offline only when connectivity says offline and leaves queued writes intact', async () => {
    const repository = new FakeRepository();
    let requests = 0;
    const remote: RemoteStore = { upload: async () => { requests++; }, scan: async () => { requests++; } };
    const engine = new SyncEngine({ ownerUid: uid, repository, remote, isSafeToReceive: () => true, online: () => false });
    await engine.syncNow();
    expect(engine.getStatus().status).toBe('offline');
    expect(engine.getStatus().pending).toBe(1);
    expect(requests).toBe(0);
    expect(repository.completed).toBe(0);
    engine.stop();
  });

  it('quarantines an incoming record scoped to a different owner', async () => {
    const repository = new FakeRepository();
    const foreign = { ...record, ownerUid: 'owner-b' };
    const remote: RemoteStore = {
      upload: async () => {},
      scan: async (_owner, _signal, receivePage) => receivePage([foreign]),
    };
    const engine = makeEngine(repository, remote);
    await engine.syncNow();
    expect(repository.received).toHaveLength(0);
    expect(engine.getStatus().status).toBe('attention');
    engine.stop();
  });

  it('refreshes the app only when a received page adds new ledger records', async () => {
    const repository = new FakeRepository();
    let refreshes = 0;
    const remote: RemoteStore = {
      upload: async () => {},
      scan: async (_owner, _signal, receivePage) => { await receivePage([record]); },
    };
    const engine = new SyncEngine({ ownerUid: uid, repository, remote, isSafeToReceive: () => true,
      onReceived: () => { refreshes++; } });
    await engine.syncNow();
    await engine.syncNow();
    expect(repository.received).toEqual([record]);
    expect(refreshes).toBe(1);
    engine.stop();
  });
});
