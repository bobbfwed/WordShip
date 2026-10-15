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

export interface RemoteStore {
  upload(record: SyncRecord, signal: AbortSignal): Promise<void>;
  scan(ownerUid: string, signal: AbortSignal, receivePage: (page: SyncRecord[]) => Promise<void>): Promise<void>;
}

export interface FirebaseRemoteStoreOptions {
  /** Scan from the beginning every time; useful for previews that must not move the engine cursor. */
  fullScan?: boolean;
}

function assertActive(signal: AbortSignal): void { if (signal.aborted) throw new DOMException('Sync cancelled.', 'AbortError'); }
function firestoreRecord(data: DocumentData, kind: SyncKind, id: string): SyncRecord {
  const { serverReceivedAt: _serverReceivedAt, ...record } = data;
  validateSyncRecord(record);
  if (record.kind !== kind || record.id !== id) throw new Error(`Malformed cloud record at ${kind}/${id}.`);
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
  constructor(
    private readonly firestore: Firestore = getFirebaseFirestore(),
    private readonly options: FirebaseRemoteStoreOptions = {},
  ) {}

  private reference(ownerUid: string, kind: SyncKind, id: string) {
    return doc(this.firestore, 'families', ownerUid, kind, id);
  }

  async upload(record: SyncRecord, signal: AbortSignal): Promise<void> {
    assertActive(signal);
    validateSyncRecord(record);
    if (record.ownerUid.length > 128 || record.id.length > 512 || record.payload === undefined) throw new Error('Cloud record is outside supported limits.');
    const reference = this.reference(record.ownerUid, record.kind, record.id);
    const existing = await getDocFromServer(reference);
    assertActive(signal);
    if (existing.exists()) {
      const saved = firestoreRecord(existing.data(), record.kind, record.id);
      if (canonicalSyncRecord(saved) !== canonicalSyncRecord(record)) throw new ImmutableRecordCollisionError(record.kind, record.id);
      return;
    }

    try {
      await setDoc(reference, { ...omitUndefined(record) as SyncRecord, serverReceivedAt: serverTimestamp() });
      assertActive(signal); // setDoc resolves only after the server accepted the write.
    } catch (writeError) {
      if (signal.aborted) throw new DOMException('Sync cancelled.', 'AbortError');
      // A competing device may have created this ID after our server read. Verify its
      // canonical bytes from the server; cached SDK snapshots never acknowledge it.
      const confirmed = await getDocFromServer(reference);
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
        const result = await getDocsFromServer(pageQuery);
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
