import 'fake-indexeddb/auto';
import { afterEach, expect, it } from 'vitest';
import { deleteDB, openDB } from 'idb';
import { IndexedDBProfileRepository } from './repository';
import type { PracticeEvent } from '../learning/records';

const ownerUid = 'durability-owner';
const stamp = '2026-10-14T12:00:00.000Z';
const opened: Array<{ name: string; repository: IndexedDBProfileRepository }> = [];
function repository(owner = ownerUid) {
  const name = `sync-durability-${crypto.randomUUID()}`;
  const value = new IndexedDBProfileRepository(name, () => new Date(stamp), { ownerUid: owner });
  opened.push({ name, repository: value });
  return { name, value };
}
afterEach(async () => {
  for (const { name, repository } of opened.splice(0)) { await repository.close(); await deleteDB(name); }
});

it('commits a practice event, its one-star grant and both outbox records atomically', async () => {
  const { name, value: repo } = repository(), { profile, words } = await repo.load();
  const sessionId = 'atomic-session', promptId = 'atomic-prompt';
  const grantId = JSON.stringify(['primary', sessionId, promptId]);
  const db = await openDB(name);
  await db.put('syncRecords', { key: JSON.stringify([ownerUid, 'primary', 'rewardGrants', grantId]), record: {
    schemaVersion: 1, ownerUid, playerId: 'primary', deviceId: 'existing-device', id: grantId, deviceSequence: 7,
    logicalTime: 7, clientCreatedAt: stamp, kind: 'rewardGrants',
    payload: { grant: { sessionId, promptId, stars: 1, createdAt: '2026-10-13T12:00:00.000Z' } },
  } });
  db.close();
  const event: PracticeEvent = { eventId: 'atomic-event', profileId: profile.id, deviceId: 'device', sessionId, promptId,
    contentId: words[0].id, subject: 'words', phase: 'assist', attemptIndex: 0, choice: 'air', firstChoice: false,
    priorHelp: true, replayCount: 0, inputMode: 'precision', outcome: 'independent_correct', timestamp: stamp, activeMs: 12.5 };
  await expect(repo.savePractice(event, true)).rejects.toThrow(/collision/i);
  expect((await repo.progress()).events).toHaveLength(0);
  expect((await repo.snapshot()).grants).toHaveLength(0);
  expect(await repo.syncPending(ownerUid)).toHaveLength(0);
});

it('marks lastSyncedAt only after the complete exchange finishes', async () => {
  const { value: repo } = repository(); await repo.load(); await repo.syncBootstrap();
  expect((await repo.syncStatus(ownerUid)).lastSyncedAt).toBeUndefined();
  await repo.syncAcknowledge(ownerUid, (await repo.syncPending(ownerUid, 500)).map(record => record.id));
  expect((await repo.syncStatus(ownerUid)).lastSyncedAt).toBeUndefined();
  await repo.syncMarkComplete();
  expect((await repo.syncStatus(ownerUid)).lastSyncedAt).toBe(stamp);
});

it('exports only the linked primary ledger and re-owns an account backup without changing immutable records', async () => {
  const { value: source } = repository('source-owner'), { value: target } = repository('target-owner');
  const { profile, words } = await source.load(); await source.syncBootstrap();
  await source.savePractice({ eventId: 'portable-event', profileId: profile.id, deviceId: 'portable-device', sessionId: 'portable-session',
    promptId: 'portable-prompt', contentId: words[0].id, subject: 'words', phase: 'assist', attemptIndex: 0, choice: 'air',
    firstChoice: false, priorHelp: true, replayCount: 0, inputMode: 'precision', outcome: 'independent_correct', timestamp: stamp, activeMs: 2.5 }, true);
  const exported = await source.snapshot();
  expect(exported.profile.cloudOwnerUid).toBe('source-owner');
  expect(exported.syncRecords?.some(record => record.id === 'portable-event')).toBe(true);
  await target.load(); await target.syncImportGuestSnapshot(exported);
  const imported = await target.snapshot();
  expect(imported.grants).toHaveLength(1);
  expect((await target.progress()).inventory.lifetimeStars).toBe(1);
  const importedEvent = imported.syncRecords?.find(record => record.id === 'portable-event');
  expect(importedEvent?.ownerUid).toBe('target-owner');
  expect((importedEvent?.payload.event as PracticeEvent).contentId).toBe(words[0].id);
});
