import {
  collection, doc, documentId, getDocFromServer, getDocsFromServer, limit, orderBy, query,
  serverTimestamp, setDoc, startAfter, startAt, Timestamp, type DocumentData, type Firestore, type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { canonicalSyncRecord, syncKinds, validateSyncRecord, type SyncKind, type SyncRecord } from './types';
import { getFirebaseFirestore } from './firebase';

export class ImmutableRecordCollisionError extends Error {
  readonly code = 'integrity-collision';
  constructor(readonly kind: SyncKind, readonly id: string) {
    super(`Cloud record ${kind}/${id} already exists with different content.`);
    this.name = 'ImmutableRecordCollisionError';
  }
}
export class SyncReceiveDeferredError extends Error {
  readonly code = 'sync-receive-deferred';
  constructor() { super('Cloud updates will be applied when the game returns to a menu.'); this.name = 'SyncReceiveDeferredError'; }
}

export class FirebaseRemoteRequestTimeoutError extends Error {
  readonly code = 'firebase-request-timeout';
  constructor(readonly operation: 'read' | 'write' | 'query', readonly timeoutMs: number) {
    super(`Cloud ${operation} did not finish within ${timeoutMs / 1000} seconds. Your changes are saved locally and will retry.`);
    this.name = 'FirebaseRemoteRequestTimeoutError';
  }
}

export interface RemoteStore {
  upload(record: SyncRecord, signal: AbortSignal): Promise<void>;
  scan(ownerUid: string, signal: AbortSignal, receivePage: (page: SyncRecord[]) => Promise<void>): Promise<void>;
}

export interface FirebaseRemoteStoreOptions {
  /** Scan from the beginning every time; useful for previews that must not move the engine cursor. */
  fullScan?: boolean;
  /** Per Firestore SDK operation deadline. Defaults to 30 seconds. */
  requestTimeoutMs?: number;
}

function assertActive(signal: AbortSignal): void { if (signal.aborted) throw new DOMException('Sync cancelled.', 'AbortError'); }

/** Race SDK work against cancellation/deadline while observing any later SDK settlement. */
function boundedRequest<T>(operation: 'read' | 'write' | 'query', request: Promise<T>, signal: AbortSignal, timeoutMs: number): Promise<T> {
  assertActive(signal);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let abortHandler: (() => void) | undefined;
  const interrupted = new Promise<never>((_, reject) => {
    abortHandler = () => reject(new DOMException('Sync cancelled.', 'AbortError'));
    signal.addEventListener('abort', abortHandler, { once: true });
    timer = setTimeout(() => reject(new FirebaseRemoteRequestTimeoutError(operation, timeoutMs)), timeoutMs);
  });
  // Promise.race attaches both fulfillment and rejection handlers to request, so a late
  // SDK rejection after cancellation/timeout is consumed rather than becoming unhandled.
  return Promise.race([request, interrupted]).finally(() => {
    if (timer !== undefined) clearTimeout(timer);
    if (abortHandler) signal.removeEventListener('abort', abortHandler);
  });
}
function firestoreRecord(data: DocumentData, kind: SyncKind, id: string): SyncRecord {
  const { serverReceivedAt: _serverReceivedAt, ...record } = data;
  const local = fromFirestoreComposition(record as SyncRecord);
  validateSyncRecord(local);
  if (local.kind !== kind || local.id !== id) throw new Error(`Malformed cloud record at ${kind}/${id}.`);
  return local;
}

function encodeComposition(value: unknown): unknown {
  if (!Array.isArray(value)) return value;
  return {
    subjects: value.map(block => (block as Record<string, unknown>)?.subject),
    questions: value.map(block => (block as Record<string, unknown>)?.questions),
  };
}

function decodeComposition(value: unknown): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Malformed cloud mission composition.');
  const wire = value as Record<string, unknown>;
  const subjects = wire.subjects;
  const questions = wire.questions;
  if (Object.keys(wire).length !== 2 || !Object.hasOwn(wire, 'subjects') || !Object.hasOwn(wire, 'questions')
    || !Array.isArray(subjects) || !Array.isArray(questions) || subjects.length < 1 || subjects.length > 20
    || subjects.length !== questions.length) throw new Error('Malformed cloud mission composition.');
  return subjects.map((subject, index) => ({ subject, questions: questions[index] }));
}

function withFirestoreComposition(record: SyncRecord): SyncRecord {
  const payload = record.payload;
  if ((record.kind === 'settingsOps' || record.kind === 'profileOps') && payload.field === 'missionComposition') {
    return { ...record, payload: { ...payload, value: encodeComposition(payload.value) } };
  }
  if (record.kind === 'sessionEvents' && payload.session && typeof payload.session === 'object') {
    const session = payload.session as Record<string, unknown>;
    if (session.plannedComposition !== undefined) {
      return { ...record, payload: { ...payload, session: { ...session, plannedComposition: encodeComposition(session.plannedComposition) } } };
    }
  }
  return record;
}

function fromFirestoreComposition(record: SyncRecord): SyncRecord {
  const payload = record.payload;
  if ((record.kind === 'settingsOps' || record.kind === 'profileOps') && payload.field === 'missionComposition') {
    return { ...record, payload: { ...payload, value: decodeComposition(payload.value) } };
  }
  if (record.kind === 'sessionEvents' && payload.session && typeof payload.session === 'object') {
    const session = payload.session as Record<string, unknown>;
    if (session.plannedComposition !== undefined) {
      return { ...record, payload: { ...payload, session: { ...session, plannedComposition: decodeComposition(session.plannedComposition) } } };
    }
  }
  return record;
}

function omitUndefined(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(omitUndefined);
  if (value && typeof value === 'object' && !(value instanceof Date) && !(value instanceof Timestamp)) {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>)
      .filter(([, child]) => child !== undefined).map(([key, child]) => [key, omitUndefined(child)]));
  }
  return value;
}

/** Firestore transport reads only from the server and stores create-only immutable records. */
export class FirebaseRemoteStore implements RemoteStore {
  private readonly cursors = new Map<string, Timestamp>();
  private readonly requestTimeoutMs: number;
  constructor(
    private readonly firestore: Firestore = getFirebaseFirestore(),
    private readonly options: FirebaseRemoteStoreOptions = {},
  ) { this.requestTimeoutMs = options.requestTimeoutMs ?? 30_000; }

  private reference(ownerUid: string, kind: SyncKind, id: string) {
    return doc(this.firestore, 'families', ownerUid, kind, id);
  }

  async upload(record: SyncRecord, signal: AbortSignal): Promise<void> {
    assertActive(signal);
    validateSyncRecord(record);
    if (record.ownerUid.length > 128 || record.id.length > 512 || record.payload === undefined) throw new Error('Cloud record is outside supported limits.');
    const reference = this.reference(record.ownerUid, record.kind, record.id);
    const existing = await boundedRequest('read', getDocFromServer(reference), signal, this.requestTimeoutMs);
    assertActive(signal);
    if (existing.exists()) {
      const saved = firestoreRecord(existing.data(), record.kind, record.id);
      if (canonicalSyncRecord(saved) !== canonicalSyncRecord(record)) throw new ImmutableRecordCollisionError(record.kind, record.id);
      return;
    }

    try {
      const transport = withFirestoreComposition(record);
      await boundedRequest('write', setDoc(reference, { ...omitUndefined(transport) as SyncRecord, serverReceivedAt: serverTimestamp() }), signal, this.requestTimeoutMs);
      assertActive(signal); // setDoc resolves only after the server accepted the write.
    } catch (writeError) {
      if (signal.aborted) throw new DOMException('Sync cancelled.', 'AbortError');
      // A timed-out write may still commit remotely. Keep it queued and let the normal
      // retry perform a server read; this pass cannot safely acknowledge it.
      if (writeError instanceof FirebaseRemoteRequestTimeoutError) throw writeError;
      // A competing device may have created this ID after our server read. Verify its
      // canonical bytes from the server; cached SDK snapshots never acknowledge it.
      const confirmed = await boundedRequest('read', getDocFromServer(reference), signal, this.requestTimeoutMs);
      assertActive(signal);
      if (!confirmed.exists()) throw writeError;
      const saved = firestoreRecord(confirmed.data(), record.kind, record.id);
      if (canonicalSyncRecord(saved) !== canonicalSyncRecord(record)) throw new ImmutableRecordCollisionError(record.kind, record.id);
    }
  }

  async scan(ownerUid: string, signal: AbortSignal, receivePage: (page: SyncRecord[]) => Promise<void>): Promise<void> {
    const pageSize = 200;
    for (const kind of syncKinds) {
      assertActive(signal);
      const path = collection(this.firestore, 'families', ownerUid, kind);
      let cursor: QueryDocumentSnapshot<DocumentData> | undefined;
      const saved = this.options.fullScan ? undefined : this.cursors.get(this.cursorKey(ownerUid, kind));
      let firstPage = true;
      while (true) {
        assertActive(signal);
        const base = [orderBy('serverReceivedAt', 'asc'), orderBy(documentId(), 'asc')];
        // Revisit the last server timestamp inclusively on each pass. This small overlap
        // catches documents sharing a commit timestamp and delayed query visibility.
        const pageQuery = cursor
          ? query(path, ...base, startAfter(cursor.get('serverReceivedAt'), cursor.id), limit(pageSize))
          : firstPage && saved
            ? query(path, ...base, startAt(saved), limit(pageSize))
            : query(path, ...base, limit(pageSize));
        const result = await boundedRequest('query', getDocsFromServer(pageQuery), signal, this.requestTimeoutMs);
        assertActive(signal);
        if (result.empty) break;
        const page = result.docs.map(snapshot => firestoreRecord(snapshot.data(), kind, snapshot.id));
        await receivePage(page);
        const end = result.docs[result.docs.length - 1];
        if (!this.options.fullScan) this.writeCursor(ownerUid, kind, end.get('serverReceivedAt'));
        if (result.size < pageSize) break;
        cursor = end;
        firstPage = false;
      }
    }
  }

  private cursorKey(ownerUid: string, kind: SyncKind): string { return `${ownerUid}:${kind}`; }
  private writeCursor(ownerUid: string, kind: SyncKind, value: unknown): void {
    if (!(value instanceof Timestamp)) return;
    this.cursors.set(this.cursorKey(ownerUid, kind), value);
  }
}
