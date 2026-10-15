import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc, type Firestore } from 'firebase/firestore';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { FirebaseRemoteStore, ImmutableRecordCollisionError } from '../../src/sync/FirebaseRemoteStore';
import type { SyncRecord } from '../../src/sync/types';

const projectId = 'demo-wordship-local';
const owner = 'parent-owner-a';
const other = 'parent-owner-b';
let environment: RulesTestEnvironment;

function grantRecord(uid: string, id: string, overrides: Record<string, unknown> = {}) {
  return {
    schemaVersion: 1, ownerUid: uid, playerId: 'primary', deviceId: 'device-a', id,
    deviceSequence: 1, logicalTime: 1, clientCreatedAt: '2026-10-14T12:00:00.000Z', kind: 'rewardGrants',
    payload: { grant: { sessionId: 'session-1', promptId: 'prompt-1', stars: 1, createdAt: '2026-10-14T12:00:00.000Z' } },
    serverReceivedAt: serverTimestamp(), ...overrides,
  };
}

beforeAll(async () => {
  environment = await initializeTestEnvironment({
    projectId,
    firestore: { rules: readFileSync(new URL('../../firebase/firestore.rules', import.meta.url), 'utf8') },
  });
});
beforeEach(async () => environment.clearFirestore());
afterAll(async () => { await environment.cleanup(); });

describe('Firestore immutable family record rules', () => {
  it('denies unauthenticated access and keeps family records isolated by UID', async () => {
    const path = doc(environment.unauthenticatedContext().firestore(), 'families', owner, 'rewardGrants', 'grant-unauth');
    await assertFails(setDoc(path, grantRecord(owner, 'grant-unauth')));

    const ownerDoc = doc(environment.authenticatedContext(owner).firestore(), 'families', owner, 'rewardGrants', 'grant-a');
    await assertSucceeds(setDoc(ownerDoc, grantRecord(owner, 'grant-a')));
    const otherClient = environment.authenticatedContext(other).firestore();
    await assertFails(setDoc(doc(otherClient, 'families', owner, 'rewardGrants', 'grant-b'), grantRecord(owner, 'grant-b')));
    await assertFails(setDoc(doc(otherClient, 'families', owner, 'rewardGrants', 'grant-a'), grantRecord(owner, 'grant-a')));
  });

  it('accepts a valid immutable grant and rejects mutation or deletion', async () => {
    const compatDb = environment.authenticatedContext(owner).firestore();
    const db = (compatDb as unknown as { _delegate: Firestore })._delegate;
    const reference = doc(db, 'families', owner, 'rewardGrants', 'grant-valid');
    await assertSucceeds(setDoc(reference, grantRecord(owner, 'grant-valid')));
    await assertFails(updateDoc(reference, { 'payload.grant.stars': 0 }));
    await assertFails(deleteDoc(reference));
  });

  it('rejects malformed envelopes, invalid grant payloads, and mismatched owner fields', async () => {
    const db = environment.authenticatedContext(owner).firestore();
    const valid = grantRecord(owner, 'grant-malformed');
    await assertFails(setDoc(doc(db, 'families', owner, 'rewardGrants', 'grant-malformed'), { ...valid, schemaVersion: 2 }));
    await assertFails(setDoc(doc(db, 'families', owner, 'rewardGrants', 'grant-owner'), grantRecord(other, 'grant-owner')));
    await assertFails(setDoc(doc(db, 'families', owner, 'rewardGrants', 'grant-zero'), grantRecord(owner, 'grant-zero', {
      payload: { grant: { sessionId: 'session-1', promptId: 'prompt-1', stars: 0, createdAt: '2026-10-14T12:00:00.000Z' } },
    })));
    await assertFails(setDoc(doc(db, 'families', owner, 'unknownKind', 'doc'), grantRecord(owner, 'doc')));
  });

  it('uploads create-only records, verifies duplicate payloads from the server, detects collisions, and scans in server order', async () => {
    const compatDb = environment.authenticatedContext(owner).firestore();
    const db = (compatDb as unknown as { _delegate: Firestore })._delegate;
    const remote = new FirebaseRemoteStore(db);
    const first: SyncRecord = {
      schemaVersion: 1, ownerUid: owner, playerId: 'primary', deviceId: 'device-a', id: 'grant-remote',
      deviceSequence: 2, logicalTime: 2, clientCreatedAt: '2026-10-14T12:01:00.000Z', kind: 'rewardGrants',
      payload: { grant: { sessionId: 'session-1', promptId: 'prompt-2', stars: 1, createdAt: '2026-10-14T12:01:00.000Z' } },
    };
    const signal = new AbortController().signal;
    await remote.upload(first, signal);
    await remote.upload(first, signal); // Matching server record is safely acknowledged.
    await expect(remote.upload({ ...first, payload: { grant: { ...first.payload.grant as object, createdAt: '2026-10-14T12:02:00.000Z' } } }, signal))
      .rejects.toBeInstanceOf(ImmutableRecordCollisionError);

    const pages: SyncRecord[][] = [];
    await remote.scan(owner, signal, async page => { pages.push(page); });
    expect(pages.flat().map(item => item.id)).toEqual(['grant-remote']);
  });
});
