import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { deleteDB, openDB } from 'idb';
import { IndexedDBProfileRepository } from './repository';
import type { PlayLog } from '../learning/records';
import type { SyncRecord } from '../sync/types';
import { decodeBackup, encodeBackup } from './backups';

const tick = (profileId: string, id: string, seconds = 1): PlayLog => ({
  id, profileId, startedAt: '2026-10-18T10:00:00.000Z', updatedAt: '2026-10-18T10:00:01.000Z', endedAt: null,
  menuDurationMs: seconds * 1000, missionDurationMs: 0, salvageDurationMs: 0, missionCount: 0,
});
const deltaRecords = (records: SyncRecord[]) => records.filter(record => record.kind === 'playLogs' && record.payload.delta);

async function newRepo(name: string, playerId = 'primary') {
  const repository = new IndexedDBProfileRepository(name, () => new Date('2026-10-18T10:00:00.000Z'), { ownerUid: 'cloud-user', playerId });
  const { profile } = await repository.load();
  return { repository, profile };
}

describe('cloud play-time batching', () => {
  it('keeps per-tick local totals while publishing one immutable delta per minute', async () => {
    const name = `wordship-play-batch-${crypto.randomUUID()}`;
    const { repository, profile } = await newRepo(name);
    for (let second = 0; second < 60; second++) await repository.recordPlayTime(tick(profile.id, 'session-one'));
    expect((await repository.syncStatus('cloud-user')).pending).toBe(1);
    const published = await repository.syncPending('cloud-user');
    const timeRecords = deltaRecords(published);
    expect(timeRecords).toHaveLength(1);
    expect((timeRecords[0].payload.delta as PlayLog).menuDurationMs).toBe(60_000);
    expect(await repository.syncPending('cloud-user')).toEqual(published);
    expect((await repository.getPlayLog('session-one'))?.menuDurationMs).toBe(60_000);
    await repository.close(); await deleteDB(name);
  });

  it('persists separate log accumulators across repository restart and flushes each once', async () => {
    const name = `wordship-play-restart-${crypto.randomUUID()}`;
    let { repository, profile } = await newRepo(name);
    await repository.recordPlayTime(tick(profile.id, 'first-log', 20));
    await repository.recordPlayTime(tick(profile.id, 'second-log', 30));
    await repository.close();
    ({ repository } = await newRepo(name));
    const pending = await repository.syncPending('cloud-user');
    const timeRecords = deltaRecords(pending);
    expect(timeRecords).toHaveLength(2);
    expect(timeRecords.map(record => (record.payload.delta as PlayLog).menuDurationMs).sort()).toEqual([20_000, 30_000]);
    expect(await repository.syncPending('cloud-user')).toEqual(pending);
    await repository.close(); await deleteDB(name);
  });

  it('does not accumulate unlinked sibling profile time or neutral ticks', async () => {
    const name = `wordship-play-siblings-${crypto.randomUUID()}`;
    const { repository, profile } = await newRepo(name);
    await repository.recordPlayTime(tick(profile.id, 'linked', 1));
    const sibling = { ...profile, id: 'sibling-child' };
    await repository.saveProfile(sibling);
    await repository.recordPlayTime(tick(sibling.id, 'sibling-log', 5));
    await repository.recordPlayTime({ ...tick(profile.id, 'linked', 0), updatedAt: '2026-10-18T10:00:05.000Z' });
    expect((await repository.syncStatus('cloud-user')).pending).toBe(1);
    const time = deltaRecords(await repository.syncPending('cloud-user'));
    expect(time).toHaveLength(1);
    expect((time[0].payload.delta as PlayLog).menuDurationMs).toBe(1000);
    await repository.close(); await deleteDB(name);
  });

  it('retains close metadata without creating records for empty ticks', async () => {
    const name = `wordship-play-metadata-${crypto.randomUUID()}`;
    const { repository, profile } = await newRepo(name);
    await repository.recordPlayTime(tick(profile.id, 'closed-log', 0));
    expect((await repository.syncStatus('cloud-user')).pending).toBe(0);
    await repository.recordPlayTime({ ...tick(profile.id, 'closed-log', 0), endedAt: '2026-10-18T10:01:00.000Z', missionCount: 1 });
    const time = deltaRecords(await repository.syncPending('cloud-user'));
    expect(time).toHaveLength(1);
    expect(time[0].payload.delta).toMatchObject({ endedAt: '2026-10-18T10:01:00.000Z', missionCount: 1, menuDurationMs: 0 });
    await repository.close(); await deleteDB(name);
  });

  it('flushes locally accumulated time before inbound projection rebuild', async () => {
    const sourceName = `wordship-play-inbound-source-${crypto.randomUUID()}`;
    const targetName = `wordship-play-inbound-target-${crypto.randomUUID()}`;
    const source = await newRepo(sourceName), target = await newRepo(targetName);
    await source.repository.recordPlayTime(tick(source.profile.id, 'shared-log', 20));
    const remote = deltaRecords(await source.repository.syncPending('cloud-user'));
    await target.repository.recordPlayTime(tick(target.profile.id, 'shared-log', 15));
    await target.repository.syncReceive('cloud-user', remote);
    expect((await target.repository.progress()).playLogs.reduce((sum, log) => sum + log.menuDurationMs, 0)).toBe(35_000);
    const queuedLocal = deltaRecords(await target.repository.syncPending('cloud-user'));
    expect(queuedLocal).toHaveLength(1);
    expect((queuedLocal[0].payload.delta as PlayLog).menuDurationMs).toBe(15_000);
    await source.repository.close(); await target.repository.close();
    await deleteDB(sourceName); await deleteDB(targetName);
  });

  it('flushes before a learning reset and orders the reset after retained time evidence', async () => {
    const name = `wordship-play-reset-${crypto.randomUUID()}`;
    const { repository, profile } = await newRepo(name);
    await repository.recordPlayTime(tick(profile.id, 'reset-log', 10));
    await repository.resetProfile({ learningHistory: true }, profile.id);
    expect(await repository.getPlayLog('reset-log')).toBeUndefined();
    const pending = await repository.syncPending('cloud-user');
    const time = deltaRecords(pending);
    const reset = pending.find(record => record.kind === 'collectionOps' && record.payload.track === 'learningHistory');
    expect(time).toHaveLength(1);
    expect(reset).toBeDefined();
    expect(time[0].logicalTime).toBeLessThan(reset!.logicalTime);
    await repository.close(); await deleteDB(name);
  });

  it('bootstraps a full play-log snapshot without also publishing its accumulator', async () => {
    const name = `wordship-play-bootstrap-${crypto.randomUUID()}`;
    const { repository, profile } = await newRepo(name);
    await repository.recordPlayTime(tick(profile.id, 'bootstrap-log', 12));
    await repository.syncBootstrap();
    await repository.syncBootstrap();
    const pending = await repository.syncPending('cloud-user');
    const logs = pending.filter(record => record.kind === 'playLogs');
    expect(logs).toHaveLength(1);
    expect(logs[0].payload.log).toMatchObject({ id: 'bootstrap-log', menuDurationMs: 12_000 });
    expect(logs[0].payload.delta).toBeUndefined();
    await repository.close(); await deleteDB(name);
  });

  it('exports and restores exact time while preserving legacy immutable delta records', async () => {
    const name = `wordship-play-backup-${crypto.randomUUID()}`;
    const { repository, profile } = await newRepo(name);
    await repository.recordPlayTime(tick(profile.id, 'backup-log', 17));
    const snapshot = await decodeBackup(await encodeBackup(await repository.snapshot()));
    expect(snapshot.playLogs?.[0].menuDurationMs).toBe(17_000);
    const ledger = (snapshot as typeof snapshot & { syncRecords?: SyncRecord[] }).syncRecords ?? [];
    expect(deltaRecords(ledger).map(record => (record.payload.delta as PlayLog).menuDurationMs)).toEqual([17_000]);
    const restoreName = `wordship-play-restore-${crypto.randomUUID()}`;
    const restore = new IndexedDBProfileRepository(restoreName);
    await restore.load();
    await restore.replaceSnapshot(snapshot);
    expect((await restore.progress()).playLogs.reduce((sum, log) => sum + log.menuDurationMs, 0)).toBe(17_000);
    await repository.close(); await restore.close(); await deleteDB(name); await deleteDB(restoreName);
  });

  it('leaves already queued legacy deltas replayable and unchanged', async () => {
    const name = `wordship-play-legacy-${crypto.randomUUID()}`;
    const { repository, profile } = await newRepo(name);
    const record: SyncRecord = { schemaVersion: 1, ownerUid: 'cloud-user', playerId: 'primary', deviceId: 'legacy-device',
      id: 'delta:legacy-record', deviceSequence: 4, logicalTime: 4, clientCreatedAt: '2026-10-17T00:00:00.000Z', kind: 'playLogs',
      payload: { delta: { ...tick(profile.id, 'legacy-log', 7), profileId: undefined } } };
    const key = JSON.stringify(['cloud-user', 'primary', 'playLogs', record.id]);
    await repository.close();
    const raw = await openDB(name, 6);
    await raw.put('syncRecords', { key, record });
    await raw.put('syncOutbox', { key, ownerUid: 'cloud-user', playerId: 'primary', record, createdAt: record.clientCreatedAt });
    raw.close();
    const reopened = await newRepo(name);
    const pending = await reopened.repository.syncPending('cloud-user');
    expect(pending.find(item => item.id === record.id)).toEqual(record);
    await reopened.repository.close(); await deleteDB(name);
  });
});
