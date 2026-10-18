import 'fake-indexeddb/auto';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import type { Firestore } from 'firebase/firestore';
import { FirebaseRemoteStore } from '../../src/sync/FirebaseRemoteStore';
import { IndexedDBProfileRepository } from '../../src/storage/repository';
import { subjectSettings } from '../../src/learning/subjects';
import type { Loadout } from '../../src/learning/progression';
import type { PracticeEvent, PlayLog, Session } from '../../src/learning/records';
import { cosmeticUnlockIds, gameplayUnlockIds, catalogSlotForItem } from '../../src/expansion/catalog';
import { encodeBackup, decodeBackup } from '../../src/storage/backups';
import { canonicalSyncRecord, type SyncRecord } from '../../src/sync/types';

const ownerUid = 'repo-contract-owner';
const projectId = 'demo-wordship-local';
const time = new Date('2026-10-14T19:00:00.000Z');
let environment: RulesTestEnvironment;
let repository: IndexedDBProfileRepository | undefined;

beforeAll(async () => {
  environment = await initializeTestEnvironment({
    projectId,
    firestore: { rules: (await import('node:fs')).readFileSync(new URL('../../firebase/firestore.rules', import.meta.url), 'utf8') },
  });
});
beforeEach(async () => environment.clearFirestore());
afterEach(async () => { await repository?.close(); repository = undefined; });

describe('Firestore rules match records emitted by IndexedDB storage', () => {
  it('resumes a retained guest-backup queue with long spelling histories without rewriting evidence or duplicating rewards', async () => {
    const guest = new IndexedDBProfileRepository(`rules-long-spelling-guest-${crypto.randomUUID()}`, () => new Date(time));
    let snapshot;
    try {
      const { profile, words } = await guest.load(), word = words[0];
      await guest.saveSession({ id: 'long-spelling-session', profileId: profile.id, seed: 1, plannedSubjects: ['spelling'],
        activeDurationMs: 1000, startedAt: time.toISOString(), endedAt: time.toISOString(), endReason: 'completed', completedPromptCount: 1 });
      for (let attemptIndex = 101; attemptIndex <= 109; attemptIndex++) {
        const completed = attemptIndex === 109;
        await guest.savePractice({ eventId: `long-spelling-${attemptIndex}`, profileId: profile.id, deviceId: 'phone-source',
          sessionId: 'long-spelling-session', promptId: 'long-spelling-prompt', contentId: word.id, subject: 'spelling',
          phase: 'assist', attemptIndex, choice: completed ? word.normalizedText : '?', firstChoice: false, priorHelp: true,
          replayCount: 101, inputMode: 'keyboard', outcome: completed ? 'modeled_completion' : 'assisted_incorrect',
          timestamp: time.toISOString(), activeMs: 400,
          spelling: { correctPrefix: completed ? word.normalizedText : word.normalizedText.slice(0, 1), mistakes: attemptIndex, timeouts: 2, timeLimitMs: 15000 },
        }, completed);
      }
      await guest.awardSalvage('long-spelling-salvage', profile.id);
      snapshot = await decodeBackup(await encodeBackup(await guest.snapshot()));
    } finally { await guest.close(); }

    const databaseName = `rules-long-spelling-cloud-${crypto.randomUUID()}`;
    repository = new IndexedDBProfileRepository(databaseName, () => new Date(time), { ownerUid });
    await repository.load();
    await repository.syncImportGuestSnapshot(snapshot);
    await repository.syncBootstrap();
    const retained = await repository.syncPending(ownerUid, 500);
    const evidence = retained.filter(record => record.kind === 'practiceEvents');
    expect(evidence).toHaveLength(9);
    for (const record of evidence) {
      const { profileId: _profileId, ...original } = snapshot.events.find(event => event.eventId === record.id)!;
      expect(record.payload.event).toEqual(original);
    }
    await repository.close();
    repository = new IndexedDBProfileRepository(databaseName, () => new Date(time), { ownerUid });
    await repository.load();
    const queued = await repository.syncPending(ownerUid, 500);
    expect(queued.map(canonicalSyncRecord)).toEqual(retained.map(canonicalSyncRecord));

    const compat = environment.authenticatedContext(ownerUid).firestore();
    const remote = new FirebaseRemoteStore((compat as unknown as { _delegate: Firestore })._delegate);
    const signal = new AbortController().signal;
    for (const record of queued) {
      await remote.upload(record, signal);
      await repository.syncAcknowledge(ownerUid, [record.id]);
    }
    // A retry confirms the original server bytes rather than creating another event/grant.
    for (const record of queued) await remote.upload(record, signal);
    expect((await repository.syncStatus(ownerUid)).pending).toBe(0);

    const downloaded: SyncRecord[] = [];
    await remote.scan(ownerUid, signal, async page => { downloaded.push(...page); });
    for (const record of evidence)
      expect(canonicalSyncRecord(downloaded.find(item => item.kind === record.kind && item.id === record.id)!)).toBe(canonicalSyncRecord(record));
    const fresh = new IndexedDBProfileRepository(`rules-long-spelling-fresh-${crypto.randomUUID()}`, () => new Date(time), { ownerUid });
    try {
      await fresh.load();
      await fresh.syncReceive(ownerUid, downloaded);
      await fresh.syncReceive(ownerUid, downloaded);
      const restored = await decodeBackup(await encodeBackup(await fresh.snapshot()));
      expect(restored.events.map(event => event.attemptIndex).sort((a, b) => a - b)).toEqual([101, 102, 103, 104, 105, 106, 107, 108, 109]);
      expect(restored.grants).toHaveLength(1);
      expect(restored.inventory).toMatchObject({ lifetimeStars: 1, salvage: 1 });
      expect(restored.events.find(event => event.attemptIndex === 109)).toMatchObject({
        outcome: 'modeled_completion', firstChoice: false, priorHelp: true, spelling: { mistakes: 109, timeouts: 2 },
      });
    } finally { await fresh.close(); }
  });

  it('accepts every current serialized record kind and rejects unsupported payload shapes', async () => {
    repository = new IndexedDBProfileRepository(`rules-contract-${crypto.randomUUID()}`, () => new Date(time), { ownerUid });
    const { profile, words } = await repository.load();
    await repository.saveProfile({ ...profile, precision: true, reducedEffects: true, narrationVolume: 0.8,
      missionComposition: [{ subject: 'words', questions: 2 }], subjects: subjectSettings(), subjectMode: 'mixed' });
    await repository.importWords('contract', profile.timezone, profile.id);
    await repository.saveWord({ ...words[0], priority: 'focus' }, profile.id);

    const event: PracticeEvent = {
      eventId: crypto.randomUUID(), profileId: profile.id, deviceId: 'device-local', sessionId: 'session-local', promptId: 'prompt-local',
      contentId: words[0].id, subject: 'words', phase: 'recognition', attemptIndex: 0, choice: words[0].id,
      firstChoice: true, priorHelp: false, replayCount: 0, inputMode: 'keyboard', outcome: 'independent_correct',
      timestamp: time.toISOString(), activeMs: 3.75,
    };
    await repository.savePractice(event, true);

    const session: Session = { id: 'session-local', profileId: profile.id, seed: 42, plannedSubjects: ['words'], activeDurationMs: 3.75,
      plannedDurationMs: 10_000, plannedQuestionCount: 1, plannedComposition: [{ subject: 'words', questions: 1 }],
      startedAt: time.toISOString(), endedAt: new Date(time.getTime() + 3).toISOString(), endReason: 'completed', completedPromptCount: 1 };
    await repository.saveSession(session);

    const log: PlayLog = { id: 'play-log-local', profileId: profile.id, playSessionId: 'play-session-local',
      startedAt: time.toISOString(), updatedAt: time.toISOString(), endedAt: null,
      menuDurationMs: 1.5, missionDurationMs: 3.75, salvageDurationMs: 0.5, missionCount: 1 };
    await repository.recordPlayTime(log);
    await repository.awardSalvage('salvage-local', profile.id);
    await repository.setCollectionCounts({ stars: 5, salvage: 3 }, profile.id);
    await repository.equipLoadout({ hull: 'hull.scout', wings: 'wing.stub-fins', canopy: 'canopy.glass-drop', nozzle: 'nozzle.single-jet',
      trail: 'trail.amber-jet', paint: 'palette.sky-pilot', paintAccent: 'palette.sky-pilot', weapon: 'weapon.pulse-blaster',
      decal: 'decal.none', map: 'map.starfield', power: 'pulse.nova-burst' } satisfies Loadout, profile.id);
    await repository.resetProfile({ learningHistory: true, wordCollection: true, adventureProgress: true, salvageProgress: true }, profile.id);
    await repository.syncBootstrap();

    const pending = await repository.syncPending(ownerUid, 500);
    const actualKinds = new Set(pending.map(record => record.kind));
    for (const kind of ['practiceEvents', 'rewardGrants', 'sessionEvents', 'wordOps', 'settingsOps', 'loadoutOps',
      'salvageAwards', 'collectionOps', 'inventoryOps', 'phonicsOps', 'playLogs'] as const) expect(actualKinds.has(kind), kind).toBe(true);

    const compat = environment.authenticatedContext(ownerUid).firestore();
    const db = (compat as unknown as { _delegate: Firestore })._delegate;
    const remote = new FirebaseRemoteStore(db);
    const signal = new AbortController().signal;
    for (const record of pending) {
      try { await remote.upload(record, signal); }
      catch (error) { throw new Error(`Rejected repository record ${record.kind}/${record.id} payload=${JSON.stringify(record.payload)}: ${error instanceof Error ? error.message : error}`); }
    }
    expect(pending.length).toBeGreaterThan(10);
  });

  it('bootstraps the full expanded inventory, preserves legacy aliases, and ZIP-round-trips it through real repository output', async () => {
    const guest = new IndexedDBProfileRepository(`rules-expanded-guest-${crypto.randomUUID()}`, () => new Date(time));
    await guest.load();
    await guest.setCollectionCounts({ stars: 100000, salvage: 100000 });
    const snapshot = await guest.snapshot();
    const gameplayIds = gameplayUnlockIds.map(id => `${catalogSlotForItem(id)}:${id}`);
    const cosmeticIds = cosmeticUnlockIds.map(id => `${catalogSlotForItem(id)}:${id}`);
    snapshot.inventory = {
      ...snapshot.inventory,
      progressionVersion: 4,
      ownedParts: [...new Set([...(snapshot.inventory.ownedParts ?? []), ...gameplayIds, 'hull:titan', 'decal:star', 'power:magnet'])],
      ownedCosmetics: [...new Set([...(snapshot.inventory.ownedCosmetics ?? []), ...cosmeticIds, 'hull:titan', 'decal:star', 'trail:gold'])],
    };
    const restored = await decodeBackup(await encodeBackup(snapshot));
    expect(restored.inventory.ownedParts).toEqual(expect.arrayContaining([...gameplayIds, 'power:power.magnet']));
    expect(restored.inventory.ownedCosmetics).toEqual(expect.arrayContaining([...cosmeticIds, 'hull:titan', 'decal:star', 'trail:gold']));

    repository = new IndexedDBProfileRepository(`rules-expanded-${crypto.randomUUID()}`, () => new Date(time), { ownerUid });
    await repository.load();
    await repository.syncImportGuestSnapshot(snapshot);
    await repository.syncBootstrap();
    const pending = await repository.syncPending(ownerUid, 500);
    const inventoryRecords = pending.filter(record => record.kind === 'inventoryOps');
    expect(inventoryRecords.length).toBeGreaterThanOrEqual(2);
    const gameplayRecords = inventoryRecords.filter(record => record.payload.field === 'ownedParts').map(record => record.payload.value as string[]);
    const cosmeticRecords = inventoryRecords.filter(record => record.payload.field === 'ownedCosmetics').map(record => record.payload.value as string[]);
    expect(gameplayRecords.some(value => [...gameplayIds, 'power:power.magnet'].every(id => value.includes(id)))).toBe(true);
    expect(cosmeticRecords.some(value => [...cosmeticIds, 'hull:titan', 'decal:star'].every(id => value.includes(id)))).toBe(true);

    const compat = environment.authenticatedContext(ownerUid).firestore();
    const db = (compat as unknown as { _delegate: Firestore })._delegate;
    const remote = new FirebaseRemoteStore(db), signal = new AbortController().signal;
    for (const record of pending) await remote.upload(record, signal);
    await guest.close();
  });
});
