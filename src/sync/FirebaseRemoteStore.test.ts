import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sdk = vi.hoisted(() => ({
  getDocFromServer: vi.fn(), getDocsFromServer: vi.fn(), setDoc: vi.fn(),
  doc: vi.fn(() => ({})), collection: vi.fn(() => ({})), documentId: vi.fn(() => ({})),
  limit: vi.fn(() => ({})), orderBy: vi.fn(() => ({})), query: vi.fn(() => ({})),
  serverTimestamp: vi.fn(() => 'server-time'), startAfter: vi.fn(() => ({})), startAt: vi.fn(() => ({})),
  Timestamp: class Timestamp {},
}));

vi.mock('firebase/firestore', () => sdk);
vi.mock('./firebase', () => ({ getFirebaseFirestore: () => ({}) }));

import { FirebaseRemoteRequestTimeoutError, FirebaseRemoteStore, ImmutableRecordCollisionError } from './FirebaseRemoteStore';
import type { SyncRecord } from './types';

const record: SyncRecord = {
  schemaVersion: 1, ownerUid: 'owner', playerId: 'primary', deviceId: 'device-a', id: 'settings-1',
  deviceSequence: 1, logicalTime: 1, clientCreatedAt: '2026-10-18T12:00:00.000Z', kind: 'settingsOps',
  payload: { field: 'precision', value: true },
};
const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

describe('FirebaseRemoteStore request deadlines', () => {
  beforeEach(() => { vi.clearAllMocks(); vi.useRealTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('releases a hung server read with a retryable timeout', async () => {
    vi.useFakeTimers();
    sdk.getDocFromServer.mockReturnValue(new Promise(() => {}));
    const pending = new FirebaseRemoteStore({} as never, { requestTimeoutMs: 12 }).upload(record, new AbortController().signal);
    const assertion = expect(pending).rejects.toMatchObject({ name: 'FirebaseRemoteRequestTimeoutError', code: 'firebase-request-timeout', operation: 'read' });
    await vi.advanceTimersByTimeAsync(12);
    await assertion;
    expect(vi.getTimerCount()).toBe(0);
  });

  it('releases a hung write without starting a second confirmation read', async () => {
    vi.useFakeTimers();
    sdk.getDocFromServer.mockResolvedValue({ exists: () => false });
    sdk.setDoc.mockReturnValue(new Promise(() => {}));
    const pending = new FirebaseRemoteStore({} as never, { requestTimeoutMs: 7 }).upload(record, new AbortController().signal);
    const assertion = expect(pending).rejects.toBeInstanceOf(FirebaseRemoteRequestTimeoutError);
    await vi.advanceTimersByTimeAsync(7);
    await assertion;
    expect(sdk.getDocFromServer).toHaveBeenCalledTimes(1);
  });

  it('releases a hung server query', async () => {
    vi.useFakeTimers();
    sdk.getDocsFromServer.mockReturnValue(new Promise(() => {}));
    const pending = new FirebaseRemoteStore({} as never, { requestTimeoutMs: 9 }).scan('owner', new AbortController().signal, async () => {});
    const assertion = expect(pending).rejects.toMatchObject({ code: 'firebase-request-timeout', operation: 'query' });
    await vi.advanceTimersByTimeAsync(9);
    await assertion;
  });

  it('aborts promptly and consumes a later SDK rejection', async () => {
    const request = deferred<never>();
    sdk.getDocFromServer.mockReturnValue(request.promise);
    const controller = new AbortController();
    const pending = new FirebaseRemoteStore({} as never, { requestTimeoutMs: 60_000 }).upload(record, controller.signal);
    const assertion = expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    controller.abort();
    await assertion;
    request.reject(new Error('late sdk failure'));
    await Promise.resolve();
  });

  it('preserves ordinary competing-write confirmation and collision checks', async () => {
    sdk.getDocFromServer
      .mockResolvedValueOnce({ exists: () => false })
      .mockResolvedValueOnce({ exists: () => true, data: () => ({ ...record, payload: { field: 'precision', value: false } }) });
    sdk.setDoc.mockRejectedValue(new Error('already exists'));
    await expect(new FirebaseRemoteStore({} as never).upload(record, new AbortController().signal))
      .rejects.toBeInstanceOf(ImmutableRecordCollisionError);
    expect(sdk.getDocFromServer).toHaveBeenCalledTimes(2);
  });

  it('does not run a competing confirmation read after a timed-out write even if the write later resolves', async () => {
    vi.useFakeTimers();
    const write = deferred<void>();
    sdk.getDocFromServer.mockResolvedValue({ exists: () => false });
    sdk.setDoc.mockReturnValue(write.promise);
    const pending = new FirebaseRemoteStore({} as never, { requestTimeoutMs: 5 }).upload(record, new AbortController().signal);
    const assertion = expect(pending).rejects.toBeInstanceOf(FirebaseRemoteRequestTimeoutError);
    await vi.advanceTimersByTimeAsync(5);
    await assertion;
    write.resolve();
    await Promise.resolve();
    expect(sdk.getDocFromServer).toHaveBeenCalledTimes(1);
    sdk.getDocFromServer.mockResolvedValue({ exists: () => true, data: () => record });
    await new FirebaseRemoteStore({} as never).upload(record, new AbortController().signal);
    expect(sdk.setDoc).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
