import 'fake-indexeddb/auto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import type { Firestore } from 'firebase/firestore';
import { FirebaseRemoteStore } from '../../src/sync/FirebaseRemoteStore';
import type { RemoteStore } from '../../src/sync/FirebaseRemoteStore';
import { SyncEngine } from '../../src/sync/SyncEngine';
import { IndexedDBProfileRepository } from '../../src/storage/repository';
import type { Word } from '../../src/storage/repository';
import { encodeBackup, decodeBackup } from '../../src/storage/backups';
import type { Loadout } from '../../src/learning/progression';

const projectId = 'demo-wordship-local';
const ownerUid = 'offline-roundtrip-parent';
const at = new Date('2026-10-18T12:00:00.000Z');
let environment: RulesTestEnvironment;
const repositories: IndexedDBProfileRepository[] = [];
const engines: SyncEngine[] = [];
const databaseNames: string[] = [];

function repository(name: string, cloud = false) {
  databaseNames.push(name);
  const value = new IndexedDBProfileRepository(name, () => new Date(at), cloud ? { ownerUid } : undefined);
  repositories.push(value);
  return value;
}

function engine(local: IndexedDBProfileRepository, remote: RemoteStore, online: () => boolean) {
  const value = new SyncEngine({ ownerUid, repository: local, remote, online, isSafeToReceive: () => true,
    debounceMs: 0, pollMs: 60_000, maxUploadRecords: 500, random: () => 0.5 });
  engines.push(value);
  return value;
}

async function makeOfflineDevice(name: string, snapshot: Awaited<ReturnType<IndexedDBProfileRepository['snapshot']>>) {
  const local = repository(name, true);
  const { profile } = await local.load();
  await local.syncImportGuestSnapshot(snapshot);
  await local.syncBootstrap();
  const offlineRemote = { upload: async () => { throw new Error('offline transport must not be called'); }, scan: async () => {
    throw new Error('offline transport must not be called');
  } };
  const offlineEngine = engine(local, offlineRemote, () => false);
  await offlineEngine.syncNow();
  expect(offlineEngine.getStatus().status).toBe('offline');
  expect((await local.syncStatus(ownerUid)).pending).toBeGreaterThan(0);
  return { local, profile, offlineEngine };
}

async function earn(local: IndexedDBProfileRepository, profileId: string, device: string, suffix: string, word: Pick<Word, 'id' | 'normalizedText'>) {
  const sessionId = `${suffix}-session`;
  await local.saveSession({ id: sessionId, profileId, seed: 17, plannedSubjects: ['words'], plannedQuestionCount: 1,
    plannedComposition: [{ subject: 'words', questions: 1 }], activeDurationMs: 321,
    startedAt: at.toISOString(), endedAt: at.toISOString(), endReason: 'completed', completedPromptCount: 1 });
  await local.savePractice({ eventId: `${suffix}-practice`, profileId, deviceId: device, sessionId: `${suffix}-session`,
    promptId: `${suffix}-prompt`, contentId: word.id, subject: 'words', phase: 'recognition', attemptIndex: 0, choice: word.normalizedText,
    firstChoice: true, priorHelp: false, replayCount: 0, inputMode: 'keyboard', outcome: 'independent_correct',
    timestamp: at.toISOString(), activeMs: 321 }, true);
  await local.awardSalvage(`${suffix}-salvage`, profileId);
}

describe('offline two-installation cloud round trip through IndexedDB and Firebase emulator', () => {
  beforeAll(async () => {
    environment = await initializeTestEnvironment({ projectId,
      firestore: { rules: (await import('node:fs')).readFileSync(new URL('../../firebase/firestore.rules', import.meta.url), 'utf8') } });
  });
  beforeEach(async () => environment.clearFirestore());
  afterEach(async () => {
    for (const value of engines.splice(0)) value.stop();
    await Promise.all(repositories.splice(0).map(value => value.close()));
    await Promise.all([...new Set(databaseNames.splice(0))].map(name => new Promise<void>((resolve, reject) => {
      const request = indexedDB.deleteDatabase(name);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error ?? new Error(`Could not delete test database ${name}.`));
      request.onblocked = () => reject(new Error(`Test database ${name} is still open.`));
    })));
  });
  afterAll(async () => {
    await environment?.cleanup();
  });

  it.each(['device-a-first', 'device-b-first'] as const)('merges independent offline work, edits, restarts, and third-device restore (%s)', async order => {
    // One guest import becomes two isolated simulated installations with separate IndexedDB stores.
    const guest = repository(`roundtrip-guest-${crypto.randomUUID()}`);
    const { profile: guestProfile, words } = await guest.load();
    const baselineWord = words.find(word => word.normalizedText === 'class')!;
    const baselineSessionId = 'roundtrip-common-session';
    await guest.saveSession({ id: baselineSessionId, profileId: guestProfile.id, seed: 11, plannedSubjects: ['words'],
      plannedQuestionCount: 1, plannedComposition: [{ subject: 'words', questions: 1 }], activeDurationMs: 900,
      startedAt: at.toISOString(), endedAt: at.toISOString(), endReason: 'completed', completedPromptCount: 1 });
    await guest.savePractice({ eventId: 'roundtrip-common-practice', profileId: guestProfile.id, deviceId: 'common-device',
      sessionId: baselineSessionId, promptId: 'roundtrip-common-prompt', contentId: baselineWord.id, subject: 'words',
      phase: 'recognition', attemptIndex: 0, choice: 'class', firstChoice: true, priorHelp: false, replayCount: 0,
      inputMode: 'keyboard', outcome: 'independent_correct', timestamp: at.toISOString(), activeMs: 900 }, true);
    await guest.awardSalvage('roundtrip-common-salvage', guestProfile.id);
    await guest.setCollectionCounts({ stars: 100, salvage: 100 }, guestProfile.id);
    const baseline = await decodeBackup(await encodeBackup(await guest.snapshot()));
    const names = [`roundtrip-a-${crypto.randomUUID()}`, `roundtrip-b-${crypto.randomUUID()}`];
    const [deviceA, deviceB] = await Promise.all(names.map(name => makeOfflineDevice(name, baseline)));

    const localWordsA = (await deviceA.local.snapshot()).words;
    const localWordsB = (await deviceB.local.snapshot()).words;
    const classA = localWordsA.find(word => word.normalizedText === 'class')!;
    const blackB = localWordsB.find(word => word.normalizedText === 'black')!;
    await earn(deviceA.local, deviceA.profile.id, 'device-a', 'earned-a', classA);
    await earn(deviceB.local, deviceB.profile.id, 'device-b', 'earned-b', blackB);

    // Each parent edits a different word and setting. Loadout updates touch independent slots.
    await deviceA.local.saveWord({ ...classA, priority: 'focus', updatedAt: at.toISOString() }, deviceA.profile.id);
    await deviceB.local.saveWord({ ...blackB, priority: 'paused', updatedAt: at.toISOString() }, deviceB.profile.id);
    await deviceA.local.saveProfile({ ...(await deviceA.local.load()).profile, precision: true });
    await deviceB.local.saveProfile({ ...(await deviceB.local.load()).profile, reducedEffects: true });
    const equippedA = (await deviceA.local.snapshot()).inventory.loadout!;
    const equippedB = (await deviceB.local.snapshot()).inventory.loadout!;
    await deviceA.local.equipLoadout({ ...equippedA, hull: 'hull.comet' } as Loadout, deviceA.profile.id);
    await deviceB.local.equipLoadout({ ...equippedB, wings: 'wing.swept-delta' } as Loadout, deviceB.profile.id);

    const authenticated = environment.authenticatedContext(ownerUid).firestore();
    const firestore = (authenticated as unknown as { _delegate: Firestore })._delegate;
    const onlineA = engine(deviceA.local, new FirebaseRemoteStore(firestore), () => true);
    const onlineB = engine(deviceB.local, new FirebaseRemoteStore(firestore), () => true);
    const first = order === 'device-a-first' ? onlineA : onlineB;
    const second = first === onlineA ? onlineB : onlineA;

    await first.syncNow();
    await second.syncNow();
    expect(onlineA.getStatus().status).toBe('synced');
    expect(onlineB.getStatus().status).toBe('synced');
    // Repeated exchanges confirm immutable IDs while both engines are active.
    await first.syncNow();
    await second.syncNow();
    expect(onlineA.getStatus().status).toBe('synced');
    expect(onlineB.getStatus().status).toBe('synced');
    for (const oldEngine of [onlineA, onlineB]) oldEngine.stop();
    await deviceA.local.close(); await deviceB.local.close();
    // Reopen both simulated installations and exchange again.
    const reopenedA = repository(names[0], true), reopenedB = repository(names[1], true);
    await reopenedA.load(); await reopenedB.load();
    const afterRestartA = engine(reopenedA, new FirebaseRemoteStore(firestore), () => true);
    const afterRestartB = engine(reopenedB, new FirebaseRemoteStore(firestore), () => true);
    await afterRestartA.syncNow(); await afterRestartB.syncNow();
    await afterRestartB.syncNow(); await afterRestartA.syncNow();
    expect(afterRestartA.getStatus().status).toBe('synced');
    expect(afterRestartB.getStatus().status).toBe('synced');

    const expectedWords = (await reopenedA.snapshot()).words;
    const expectedSnapshot = (await reopenedA.snapshot());
    const verify = async (local: IndexedDBProfileRepository) => {
      const snapshot = await local.snapshot();
      expect(snapshot.inventory.lifetimeStars).toBe(102);
      expect(snapshot.inventory.salvage).toBe(102);
      expect(snapshot.events.map(event => event.eventId).filter(id => id.startsWith('roundtrip-common-') || id.startsWith('earned-')).sort())
        .toEqual(['earned-a-practice', 'earned-b-practice', 'roundtrip-common-practice']);
      expect(snapshot.grants.filter(grant => grant.promptId.startsWith('roundtrip-common-') || grant.promptId.startsWith('earned-'))).toHaveLength(3);
      expect((snapshot.salvageAwards ?? []).map(award => award.id).filter(id => id.startsWith('roundtrip-common-') || id.startsWith('earned-')).sort())
        .toEqual(['earned-a-salvage', 'earned-b-salvage', 'roundtrip-common-salvage']);
      expect(snapshot.words.find(word => word.normalizedText === 'class')?.priority).toBe('focus');
      expect(snapshot.words.find(word => word.normalizedText === 'black')?.priority).toBe('paused');
      expect(snapshot.profile).toMatchObject({ precision: true, reducedEffects: true });
      expect(snapshot.inventory.loadout).toMatchObject({ hull: 'hull.comet', wings: 'wing.swept-delta' });
      expect((await local.syncStatus(ownerUid)).pending).toBe(0);
    };
    await verify(reopenedA); await verify(reopenedB);
    expect(expectedWords).toHaveLength(words.length);

    // A clean third installation receives the shared ledger through the production engine.
    const fresh = repository(`roundtrip-fresh-${crypto.randomUUID()}`, true);
    await fresh.load();
    await fresh.syncBootstrap();
    const freshEngine = engine(fresh, new FirebaseRemoteStore(firestore), () => true);
    await freshEngine.syncNow(); await freshEngine.syncNow();
    expect(freshEngine.getStatus().status).toBe('synced');
    await verify(fresh);
    expect((await fresh.snapshot()).events.map(event => event.eventId).sort()).toEqual(expectedSnapshot.events.map(event => event.eventId).sort());
    const restoredBackup = await decodeBackup(await encodeBackup(await fresh.snapshot()));
    expect(restoredBackup.inventory).toMatchObject({ lifetimeStars: 102, salvage: 102 });
    expect(restoredBackup.grants.map(grant => grant.promptId).sort()).toEqual(['earned-a-prompt', 'earned-b-prompt', 'roundtrip-common-prompt']);
  }, 60_000);
});
