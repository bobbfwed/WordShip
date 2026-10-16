import { expect, it } from 'vitest';
import { mergeProgress } from './MergeProgress';
import { replaySettingsOps } from './ReplaySettingsOps';
import { replayWordOps } from './ReplayWordOps';
import { resolveConflicts } from './ConflictResolver';
import { Outbox, type OutboxStore } from './Outbox';
import { validateSyncRecord, type SyncRecord } from './types';

function record(kind: SyncRecord['kind'], id: string, logicalTime: number, payload: Record<string, unknown>, deviceId = 'device-a'): SyncRecord {
  return { schemaVersion: 1, ownerUid: 'owner', playerId: 'primary', deviceId, id, deviceSequence: logicalTime + 1,
    logicalTime, clientCreatedAt: '2026-10-14T12:00:00.000Z', kind, payload };
}

it('merges 100 shared grants and independent 20 plus 15 grants in either reconnect order', () => {
  const base = Array.from({ length: 100 }, (_, index) => record('rewardGrants', `base-${index}`, index + 1,
    { grant: { sessionId: 'base', promptId: `prompt-${index}`, stars: 1, createdAt: '2026-10-14T12:00:00.000Z' } }));
  const a = Array.from({ length: 20 }, (_, index) => record('rewardGrants', `a-${index}`, index + 101,
    { grant: { sessionId: 'a', promptId: `prompt-${index}`, stars: 1, createdAt: '2026-10-14T12:00:00.000Z' } }, 'device-a'));
  const b = Array.from({ length: 15 }, (_, index) => record('rewardGrants', `b-${index}`, index + 121,
    { grant: { sessionId: 'b', promptId: `prompt-${index}`, stars: 1, createdAt: '2026-10-14T12:00:00.000Z' } }, 'device-b'));
  const one = mergeProgress([base, a, b].flat()), two = mergeProgress([b, base, a].flat());
  expect(one.adventureStars).toBe(135);
  expect(two.adventureStars).toBe(135);
  expect(mergeProgress([base, a, b].flat(), [base, a].flat()).adventureStars).toBe(135);
});

it('keeps parent word field edits newer than a late duplicate create and retains aliases', () => {
  const key = 'word|en-us|hello';
  const create = record('wordOps', 'create-a', 1, { action: 'create', wordKey: key, aliases: ['old-local-id'],
    word: { normalizedText: 'hello', displayText: 'hello', introducedDate: '2026-01-01', createdAt: '2026-01-01T00:00:00Z',
      priority: 'normal', active: true, tags: [], audioRef: null, audioStatus: 'needs_preview_or_approved_clip' } });
  const edit = record('wordOps', 'date-edit', 2, { action: 'set', wordKey: key, field: 'introducedDate', value: '2026-06-01' }, 'device-b');
  const lateClone = record('wordOps', 'create-b', 3, { action: 'create', wordKey: key, aliases: ['new-local-id'],
    word: { normalizedText: 'hello', displayText: 'hello', introducedDate: '2025-01-01', createdAt: '2025-01-01T00:00:00Z',
      priority: 'rare', active: true, tags: [], audioRef: null, audioStatus: 'needs_preview_or_approved_clip' } }, 'device-c');
  const result = replayWordOps([lateClone, edit, create]);
  expect(result.words[0]).toMatchObject({ introducedDate: '2026-06-01', priority: 'normal' });
  expect(result.aliases).toMatchObject({ 'old-local-id': key, 'new-local-id': key });
});

it('replays settings winners and exposes only contradictory parent edits as conflicts', () => {
  const create = record('wordOps', 'create', 1, { action: 'create', wordKey: 'word|en-us|hello', aliases: [], word: { normalizedText: 'hello' } });
  const first = record('settingsOps', 'setting-a', 2, { field: 'precision', value: true }, 'device-a');
  const second = record('settingsOps', 'setting-b', 3, { field: 'precision', value: false }, 'device-b');
  expect(replaySettingsOps([second, first]).values.precision).toBe(false);
  expect(resolveConflicts([create, first, second])).toMatchObject([{ scope: 'settingsOps', field: 'precision', selected: second }]);
});

it('accepts an optional saved screen-shake preference while validating its boolean value', () => {
  const valid = record('settingsOps', 'shake-setting', 4, { field: 'screenShake', value: false });
  expect(() => validateSyncRecord(valid)).not.toThrow();
  expect(() => validateSyncRecord({ ...valid, payload: { field: 'screenShake', value: 'yes' } })).toThrow();
});

it('keeps the durable outbox idempotent and rejects same-ID payload changes', async () => {
  const rows = new Map<string, SyncRecord>();
  const store: OutboxStore = { add: async item => { rows.set(item.id, item); }, get: async id => rows.get(id),
    pending: async owner => [...rows.values()].filter(item => item.ownerUid === owner), acknowledge: async (_owner, ids) => { ids.forEach(id => rows.delete(id)); },
    status: async owner => ({ pending: [...rows.values()].filter(item => item.ownerUid === owner).length }) };
  const outbox = new Outbox(store), fact = record('settingsOps', 'one', 1, { field: 'precision', value: true });
  await outbox.add(fact); await outbox.add({ ...fact, deviceId: 'restored-copy', deviceSequence: 90, logicalTime: 90 });
  expect(await outbox.pending('owner')).toHaveLength(1);
  await expect(outbox.add({ ...fact, payload: { field: 'precision', value: false } })).rejects.toThrow(/collision/i);
});
