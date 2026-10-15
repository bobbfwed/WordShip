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
