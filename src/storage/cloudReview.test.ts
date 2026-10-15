import 'fake-indexeddb/auto';
import { afterEach, expect, it } from 'vitest';
import { deleteDB } from 'idb';
import { IndexedDBProfileRepository } from './repository';
import type { PracticeEvent, Session } from '../learning/records';
import { canonicalSyncRecord, type SyncRecord } from '../sync/types';
import { resolveLoadout } from '../learning/progression';
import { encodeBackup, decodeBackup } from './backups';

const uid = 'review-owner';
const stamp = '2026-10-14T12:00:00.000Z';
const opened: { name: string; repo: IndexedDBProfileRepository }[] = [];
async function client(cloud = true) {
  const name = `cloud-review-${crypto.randomUUID()}`;
  const repo = new IndexedDBProfileRepository(name, () => new Date(stamp), cloud ? { ownerUid: uid } : undefined);
  opened.push({ name, repo }); await repo.load();
  return repo;
}
afterEach(async () => { for (const { name, repo } of opened.splice(0)) { await repo.close(); await deleteDB(name); } });

async function practice(repo: IndexedDBProfileRepository, count: number, prefix: string) {
  const { profile, words } = await repo.load();
  const session: Session = { id: `${prefix}-mission`, profileId: profile.id, seed: 1, plannedSubjects: ['words'],
    activeDurationMs: 1000.5, startedAt: stamp, endedAt: null, endReason: null, completedPromptCount: 0 };
  await repo.saveSession(session);
  for (let i = 0; i < count; i++) {
    const event: PracticeEvent = { eventId: `${prefix}-event-${i}`, profileId: profile.id, deviceId: prefix,
      sessionId: session.id, promptId: `${prefix}-prompt-${i}`, contentId: words[0].id, subject: 'words',
      phase: 'assist', attemptIndex: 0, choice: words[0].normalizedText, firstChoice: false, priorHelp: true,
      replayCount: 0, inputMode: 'precision', outcome: 'modeled_completion', timestamp: stamp, activeMs: 400.25 };
    await repo.savePractice(event, true);
  }
  await repo.saveSession({ ...session, endedAt: stamp, endReason: 'completed', completedPromptCount: count });
}
async function pending(repo: IndexedDBProfileRepository) { return repo.syncPending(uid, 500); }
function union(...groups: SyncRecord[][]) {
  const records = new Map<string, SyncRecord>();
  for (const record of groups.flat()) {
    const key = `${record.kind}/${record.id}`, prior = records.get(key);
    if (prior) expect(canonicalSyncRecord(record)).toBe(canonicalSyncRecord(prior)); else records.set(key, record);
  }
  return [...records.values()];
}
async function acknowledge(repo: IndexedDBProfileRepository) { await repo.syncAcknowledge(uid, (await pending(repo)).map(record => record.id)); }

it('merges independently bootstrapped copies of 100 stars plus 20 and 15 offline in both reconnect orders', async () => {
  const guest = await client(false); await practice(guest, 100, 'baseline'); const snapshot = await guest.snapshot();
  for (const reverse of [false, true]) {
    const a = await client(), b = await client();
    await a.syncImportGuestSnapshot(snapshot); await b.syncImportGuestSnapshot(snapshot);
    await a.syncBootstrap(); await b.syncBootstrap();
    await practice(a, 20, `a-${reverse}`); await practice(b, 15, `b-${reverse}`);
    const batches = [await pending(a), await pending(b)];
    if (reverse) batches.reverse();
    const remote = union(...batches);
    await a.syncReceive(uid, remote); await b.syncReceive(uid, remote.slice().reverse());
    expect((await a.progress()).inventory.lifetimeStars).toBe(135);
    expect((await b.progress()).inventory.lifetimeStars).toBe(135);
    await a.syncReceive(uid, remote); await b.syncReceive(uid, remote);
    expect((await a.snapshot()).grants).toHaveLength(135);
    expect((await b.snapshot()).grants).toHaveLength(135);
  }
});

it('replays parent field edits independently of inbound page order and merges different fields', async () => {
  const a = await client(), b = await client(); await a.syncBootstrap(); await b.syncBootstrap();
  const baseline = union(await pending(a), await pending(b));
  await a.syncReceive(uid, baseline); await b.syncReceive(uid, baseline); await acknowledge(a); await acknowledge(b);
  const wordA = (await a.load()).words.find(word => word.normalizedText === 'what')!;
  const wordB = (await b.load()).words.find(word => word.normalizedText === 'what')!;
  await a.saveWord({ ...wordA, priority: 'focus' });
  await b.saveWord({ ...wordB, introducedDate: '2026-09-01' });
  const edits = union(await pending(a), await pending(b));
  for (const record of edits) await a.syncReceive(uid, [record]);
  for (const record of edits.slice().reverse()) await b.syncReceive(uid, [record]);
  for (const repo of [a, b]) expect((await repo.load()).words.find(word => word.normalizedText === 'what')).toMatchObject({ priority: 'focus', introducedDate: '2026-09-01' });
  await acknowledge(a); await acknowledge(b);
  const nowA = (await a.load()).words.find(word => word.normalizedText === 'what')!;
  const nowB = (await b.load()).words.find(word => word.normalizedText === 'what')!;
  await a.saveWord({ ...nowA, priority: 'rare' }); await b.saveWord({ ...nowB, priority: 'normal' });
  const conflicts = union(await pending(a), await pending(b));
  for (const record of conflicts) await a.syncReceive(uid, [record]);
  for (const record of conflicts.slice().reverse()) await b.syncReceive(uid, [record]);
  expect((await a.load()).words.find(word => word.normalizedText === 'what')?.priority).toBe((await b.load()).words.find(word => word.normalizedText === 'what')?.priority);
});

it('preserves completed sessions, fractional play-time records and repeated restore identity', async () => {
  const a = await client(), b = await client(); await a.syncBootstrap(); await b.syncBootstrap();
  await practice(a, 1, 'session-review');
  const { profile } = await a.load();
  await a.recordPlayTime({ id: 'time-review', profileId: profile.id, playSessionId: 'tab-review', startedAt: stamp,
    updatedAt: stamp, endedAt: null, menuDurationMs: 1500.25, missionDurationMs: 400.5, salvageDurationMs: 0, missionCount: 1 });
  const records = await pending(a); await b.syncReceive(uid, records);
  expect((await b.progress()).sessions.find(session => session.id === 'session-review-mission')).toMatchObject({ endedAt: stamp, completedPromptCount: 1 });
  expect((await b.progress()).playLogs.find(log => log.playSessionId === 'tab-review')).toMatchObject({ menuDurationMs: 1500.25, missionDurationMs: 400.5 });
  const backup = await a.snapshot();
  await b.syncImportGuestSnapshot(backup); await b.syncImportGuestSnapshot(backup);
  expect((await b.progress()).inventory.lifetimeStars).toBe(1);
  expect((await b.snapshot()).grants).toHaveLength(1);
});

it('does not apply a cloud word operation to an unlinked sibling profile', async () => {
  const a = await client(), b = await client(); await a.syncBootstrap(); await b.syncBootstrap();
  const sibling = await b.createProfile('Sibling');
  const siblingBefore = (await b.snapshot(sibling.id)).words;
  const word = (await a.load()).words.find(word => word.normalizedText === 'class')!;
  await a.saveWord({ ...word, priority: 'focus' });
  await b.syncReceive(uid, await pending(a));
  expect((await b.snapshot(sibling.id)).words).toEqual(siblingBefore);
  expect((await b.load()).words.find(word => word.normalizedText === 'class')?.priority).toBe('focus');
});

it('keeps parallel same-spelling aliases connected to all recognition history', async () => {
  const a = await client(), b = await client(); await a.syncBootstrap(); await b.syncBootstrap();
  await a.importWords('hello', 'America/Los_Angeles'); await b.importWords('hello', 'America/Los_Angeles');
  for (const [index, repo] of [a, b].entries()) {
    const { profile, words } = await repo.load(), word = words.find(word => word.normalizedText === 'hello')!;
    await repo.savePractice({ eventId: `hello-${index}`, profileId: profile.id, deviceId: `hello-device-${index}`, sessionId: `hello-session-${index}`,
      promptId: 'hello', contentId: word.id, subject: 'words', phase: 'assist', attemptIndex: 0, choice: 'hello', firstChoice: false,
      priorHelp: true, replayCount: 0, inputMode: 'precision', outcome: 'modeled_completion', timestamp: stamp, activeMs: 1 }, true);
  }
  const records = union(await pending(a), await pending(b));
  // Firestore scans evidence collections before content operations.
  const byKind = [...records.filter(record => record.kind === 'practiceEvents'), ...records.filter(record => record.kind !== 'practiceEvents')];
  for (const repo of [a, b]) {
    for (const record of byKind) await repo.syncReceive(uid, [record]);
    const word = (await repo.load()).words.filter(word => word.normalizedText === 'hello');
    expect(word).toHaveLength(1);
    expect((await repo.progress()).events.filter(event => event.contentId === word[0].id)).toHaveLength(2);
  }
});

it('combines separate hull and trail edits and validates equipment against newly merged ownership', async () => {
  const a = await client(), b = await client(); await a.syncBootstrap(); await b.syncBootstrap();
  await a.setCollectionCounts({ stars: 90, salvage: 30 });
  const baseline = union(await pending(a), await pending(b));
  await a.syncReceive(uid, baseline); await b.syncReceive(uid, baseline); await acknowledge(a); await acknowledge(b);
  const inventoryA = (await a.progress()).inventory, inventoryB = (await b.progress()).inventory;
  await a.equipLoadout({ ...resolveLoadout(inventoryA.loadout, 90, inventoryA.ownedParts, 30, inventoryA.ownedCosmetics), hull: 'hull.dart' });
  await b.equipLoadout({ ...resolveLoadout(inventoryB.loadout, 90, inventoryB.ownedParts, 30, inventoryB.ownedCosmetics), trail: 'trail.ice-spray' });
  const edits = union(await pending(a), await pending(b));
  await a.syncReceive(uid, edits); await b.syncReceive(uid, edits.slice().reverse());
  for (const repo of [a, b]) expect((await repo.progress()).inventory.loadout).toMatchObject({ hull: 'hull.dart', trail: 'trail.ice-spray' });
});

it('merges primary paint and accent paint from different devices in either receive order', async () => {
  const a = await client(), b = await client(); await a.syncBootstrap(); await b.syncBootstrap();
  await a.setCollectionCounts({ stars: 100000, salvage: 100000 });
  const baseline = union(await pending(a), await pending(b));
  await a.syncReceive(uid, baseline); await b.syncReceive(uid, baseline);
  await acknowledge(a); await acknowledge(b);
  const inventoryA = (await a.progress()).inventory, inventoryB = (await b.progress()).inventory;
  await a.equipLoadout({ ...resolveLoadout(inventoryA.loadout, inventoryA.lifetimeStars, inventoryA.ownedParts,
    inventoryA.salvage, inventoryA.ownedCosmetics), paint: 'palette.firecracker', canopy: 'canopy.twin-canopy' });
  await b.equipLoadout({ ...resolveLoadout(inventoryB.loadout, inventoryB.lifetimeStars, inventoryB.ownedParts,
    inventoryB.salvage, inventoryB.ownedCosmetics), paintAccent: 'palette.mint-ranger', nozzle: 'nozzle.twin-jet' });
  const edits = union(await pending(a), await pending(b));
  await a.syncReceive(uid, edits); await b.syncReceive(uid, edits.slice().reverse());
  for (const repo of [a, b]) expect((await repo.progress()).inventory.loadout).toMatchObject({
    paint: 'palette.firecracker', paintAccent: 'palette.mint-ranger', canopy: 'canopy.twin-canopy', nozzle: 'nozzle.twin-jet',
  });
});

it('synchronizes parent count reductions and explicit resets without reviving old awards', async () => {
  const a = await client(), b = await client(); await a.syncBootstrap(); await b.syncBootstrap(); await practice(a, 6, 'reset-review');
  await a.setCollectionCounts({ salvage: 6 });
  const baseline = union(await pending(a), await pending(b));
  await a.syncReceive(uid, baseline); await b.syncReceive(uid, baseline); await acknowledge(a); await acknowledge(b);
  await a.setCollectionCounts({ stars: 2 });
  await b.syncReceive(uid, await pending(a));
  expect((await b.progress()).inventory).toMatchObject({ lifetimeStars: 2, salvage: 6 });
  expect((await b.progress()).inventory.ownedParts).toContain('weapon:weapon.twin-needles');
  await a.resetProfile({ adventureProgress: true });
  await b.syncReceive(uid, await pending(a)); await b.syncReceive(uid, baseline);
  expect((await b.progress()).inventory).toMatchObject({ lifetimeStars: 0, salvage: 6 });
  expect((await b.progress()).inventory.ownedParts).not.toContain('weapon:twin');
});

it('rebuilds a populated cloud ledger on a fresh zero-progress installation', async () => {
  const guest = await client(false); await practice(guest, 6, 'fresh-device');
  const a = await client(), fresh = await client();
  await a.syncImportGuestSnapshot(await guest.snapshot()); await a.syncBootstrap();
  await fresh.syncBootstrap();
  const records = union(await pending(a), await pending(fresh));
  await a.syncReceive(uid, records); await fresh.syncReceive(uid, records);
  expect((await a.progress()).inventory.lifetimeStars).toBe(6);
  expect((await fresh.progress()).inventory.lifetimeStars).toBe(6);
  expect((await fresh.progress()).events).toHaveLength(6);
});

it('keeps fresh-install defaults below explicit cloud edits even with a short prior logical clock', async () => {
  const fresh = await client(); await fresh.syncBootstrap();
  const template = (await pending(fresh))[0];
  const edits: SyncRecord[] = [
    { ...template, kind: 'settingsOps', id: 'prior-parent-setting', deviceId: 'prior-device', logicalTime: 1,
      payload: { field: 'timezone', value: 'Pacific/Auckland' } },
    { ...template, kind: 'wordOps', id: 'prior-parent-word', deviceId: 'prior-device', logicalTime: 2,
      payload: { action: 'set', wordKey: 'word|en-us|what', field: 'priority', value: 'focus' } },
  ];
  await fresh.syncReceive(uid, edits);
  expect((await fresh.load()).profile.timezone).toBe('Pacific/Auckland');
  expect((await fresh.load()).words.find(word => word.normalizedText === 'what')?.priority).toBe('focus');
});

it('round-trips a cloud ZIP with original aliased evidence and restores it without payload collisions', async () => {
  const a = await client(), b = await client(); await a.syncBootstrap(); await b.syncBootstrap();
  await a.importWords('hello', 'America/Los_Angeles'); await b.importWords('hello', 'America/Los_Angeles');
  const { profile, words } = await a.load(), word = words.find(word => word.normalizedText === 'hello')!;
  await a.saveSession({ id: 'zip-session', profileId: profile.id, seed: 1, plannedSubjects: ['words'], activeDurationMs: 1000,
    startedAt: stamp, endedAt: stamp, endReason: 'completed', completedPromptCount: 1 });
  await a.savePractice({ eventId: 'zip-event', profileId: profile.id, deviceId: 'zip-source', sessionId: 'zip-session',
    promptId: 'zip-prompt', contentId: word.id, subject: 'words', phase: 'assist', attemptIndex: 0, choice: 'hello',
    firstChoice: false, priorHelp: true, replayCount: 0, inputMode: 'precision', outcome: 'modeled_completion', timestamp: stamp, activeMs: 400 }, true);
  const original = union(await pending(a), await pending(b)); await b.syncReceive(uid, original);
  const saved = await decodeBackup(await encodeBackup(await b.snapshot()));
  expect(saved.syncRecords?.some(record => record.id === 'zip-event')).toBe(true);
  const fresh = await client(); await fresh.syncImportGuestSnapshot(saved); await fresh.syncBootstrap();
  const final = union(original, await pending(fresh)); await fresh.syncReceive(uid, final);
  expect((await fresh.progress()).inventory.lifetimeStars).toBe(1);
  expect((await fresh.progress()).events).toHaveLength(1);
});

it('keeps approved bundled audio and local settings usable when linking an existing guest child', async () => {
  const guest = await client(false), { profile, words } = await guest.load();
  await guest.saveProfile({ ...profile, cuesReviewed: true, precision: true, voiceReviewed: true,
    missionComposition: [{ subject: 'math', questions: 2 }], subjectMode: 'math' });
  const word = words.find(word => word.normalizedText === 'black')!;
  await guest.saveWord({ ...word, audioRef: 'bundled-word-black', audioStatus: 'approved_recording' });
  const target = await client(); await target.syncImportGuestSnapshot(await guest.snapshot());
  const loaded = await target.load();
  expect(loaded.profile).toMatchObject({ cuesReviewed: true, precision: true, subjectMode: 'math', missionComposition: [{ subject: 'math', questions: 2 }] });
  expect(loaded.words.find(word => word.normalizedText === 'black')).toMatchObject({ audioRef: 'bundled-word-black', audioStatus: 'approved_recording' });
});

it('exports a cloud word first downloaded on a fresh installation as valid JSON and full ZIP', async () => {
  const a = await client(), fresh = await client(); await a.syncBootstrap(); await fresh.syncBootstrap();
  await a.importWords('hello', 'America/Los_Angeles');
  await fresh.syncReceive(uid, await pending(a));
  const snapshot = await fresh.snapshot();
  expect(snapshot.words.find(word => word.normalizedText === 'hello')).toBeDefined();
  await expect(encodeBackup(snapshot)).resolves.toBeInstanceOf(Blob);
});

it('uses the server-confirmed ordering envelope when a copied operation has the same immutable payload', async () => {
  const a = await client(), b = await client(); await a.syncBootstrap(); await b.syncBootstrap();
  const baseline = union(await pending(a), await pending(b));
  await a.syncReceive(uid, baseline); await b.syncReceive(uid, baseline); await acknowledge(a); await acknowledge(b);
  const word = (await a.load()).words.find(word => word.normalizedText === 'what')!;
  await a.saveWord({ ...word, priority: 'focus' });
  const focus = (await pending(a)).find(record => record.kind === 'wordOps' && record.payload.value === 'focus')!;
  const serverFocus = { ...focus, logicalTime: focus.logicalTime + 1000, deviceSequence: focus.deviceSequence + 1000 };
  const rare = { ...focus, id: crypto.randomUUID(), logicalTime: focus.logicalTime + 500, payload: { ...focus.payload, value: 'rare' } };
  await a.syncReceive(uid, [rare, serverFocus]); await b.syncReceive(uid, [serverFocus, rare]);
  for (const repo of [a, b]) expect((await repo.load()).words.find(word => word.normalizedText === 'what')?.priority).toBe('focus');
});
