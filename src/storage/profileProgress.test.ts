import 'fake-indexeddb/auto';
import { deleteDB, openDB } from 'idb';
import { expect, it, vi } from 'vitest';
import { IndexedDBProfileRepository } from './repository';
import { decodeBackup, encodeBackup } from './backups';
import { progressionVersion, resolveLoadout } from '../learning/progression';
import type { PracticeEvent, Session } from '../learning/records';

async function fixture() {
  const name = `profile-review-${crypto.randomUUID()}`, repository = new IndexedDBProfileRepository(name), { profile, words } = await repository.load();
  const stamp = new Date().toISOString(), session: Session = { id: 'shared-session', profileId: profile.id, playSessionId: 'tab', seed: 1, plannedSubjects: ['words'], activeDurationMs: 250,
    startedAt: stamp, endedAt: stamp, endReason: 'finish_now', completedPromptCount: 1 };
  await repository.saveSession(session);
  const event: PracticeEvent = { eventId: 'shared-event', profileId: profile.id, deviceId: 'device', sessionId: session.id, promptId: 'prompt', contentId: words[0].id,
    subject: 'words', phase: 'assist', attemptIndex: 0, choice: words[0].normalizedText, firstChoice: false, priorHelp: true, replayCount: 0,
    inputMode: 'precision', outcome: 'modeled_completion', timestamp: stamp, activeMs: 250 };
  await repository.savePractice(event, true); await repository.awardSalvage('shared-award');
  await repository.savePlayLog({ id: JSON.stringify([profile.id, 'tab']), playSessionId: 'tab', profileId: profile.id, startedAt: stamp, updatedAt: stamp, endedAt: stamp,
    menuDurationMs: 300, missionDurationMs: 500, salvageDurationMs: 600, missionCount: 1 });
  return { name, repository, profile, event, cleanup: async () => { await repository.close(); await deleteDB(name); } };
}

it('keeps both counts atomic and retains earned upgrades when a parent lowers the totals', async () => {
  const f = await fixture();
  try {
    await f.repository.setCollectionCounts({ stars: 100000, salvage: 100000 });
    await f.repository.equipLoadout({ ...resolveLoadout(undefined, 100000, [], 100000), hull: 'hull.dart', weapon: 'weapon.prism-lance', map: 'map.magma-station' });
    const before = await f.repository.snapshot();
    await expect(f.repository.setCollectionCounts({ stars: 0, salvage: -1 })).rejects.toThrow('whole numbers');
    expect((await f.repository.snapshot()).inventory).toEqual(before.inventory);
    await f.repository.setCollectionCounts({ stars: 0, salvage: 0 });
    const lowered = await f.repository.snapshot(); expect(lowered.inventory.loadout).toEqual(before.inventory.loadout);
    expect(lowered.inventory.ownedParts).toContain('map:map.magma-station'); expect(lowered.inventory.ownedCosmetics).toContain('hull:hull.dart');
    expect((await decodeBackup(await encodeBackup(lowered))).inventory.lifetimeStars).toBe(0);
  } finally { await f.cleanup(); }
});

it('clears evidence and its ledger together while preserving ship, avatar, phonics and Salvage idempotency', async () => {
  const f = await fixture();
  try {
    await f.repository.setCollectionCounts({ stars: 90, salvage: 30 });
    await f.repository.equipLoadout({ ...resolveLoadout(undefined, 90, [], 30), hull: 'hull.dart' });
    const before = await f.repository.snapshot(), sibling = await f.repository.createProfile('Sibling');
    await f.repository.resetProfile({ learningHistory: true });
    const reset = await f.repository.snapshot(); expect(reset.events).toEqual([]); expect(reset.grants).toEqual([]); expect(reset.sessions).toEqual([]);
    expect(reset.inventory.loadout).toEqual(before.inventory.loadout); expect(reset.profile.avatar).toEqual(before.profile.avatar);
    expect(reset.inventory.lifetimeStars).toBe(90); expect(reset.salvageAwards).toEqual(before.salvageAwards);
    await f.repository.replaceSnapshot(await decodeBackup(await encodeBackup(reset)));
    expect((await f.repository.awardSalvage('shared-award')).salvage).toBe(30);
    await f.repository.resetProfile({ wordCollection: true });
    expect((await f.repository.snapshot()).phonics).toEqual(before.phonics);
    await expect(encodeBackup(await f.repository.snapshot())).resolves.toBeInstanceOf(Blob);
    expect((await f.repository.listProfiles()).find(profile => profile.id === sibling.id)).toEqual(sibling);
  } finally { await f.cleanup(); }
});

it('resets each reward track without clearing the other track or keeping legacy cosmetic unlocks', async () => {
  const f = await fixture();
  try {
    const db = await openDB(f.name); await db.put('inventory', { profileId: f.profile.id, lifetimeStars: 100, progressionVersion: 4,
      ownedParts: ['hull:comet', 'trail:gold', 'weapon:prism'], ownedCosmetics: ['hull:comet', 'trail:gold'],
      loadout: { ...resolveLoadout(undefined, 0), hull: 'comet', trail: 'gold', weapon: 'prism' } }); db.close();
    await f.repository.resetProfile({ adventureProgress: true });
    const adventure = (await f.repository.snapshot()).inventory;
    expect(adventure.lifetimeStars).toBe(0); expect(adventure.loadout).toMatchObject({ hull: 'hull.comet', trail: 'trail.solar-flare', weapon: 'weapon.pulse-blaster' });
    await f.repository.setAdventureStars(40); await f.repository.equipLoadout({ ...adventure.loadout!, power: 'pulse.shock-ring' });
    await f.repository.resetProfile({ salvageProgress: true });
    const cosmetics = (await f.repository.snapshot()).inventory;
    expect(cosmetics.loadout).toMatchObject({ hull: 'hull.scout', trail: 'trail.amber-jet', power: 'pulse.shock-ring' }); expect(cosmetics.lifetimeStars).toBe(40);
    await expect(encodeBackup(await f.repository.snapshot())).resolves.toBeInstanceOf(Blob);
  } finally { await f.cleanup(); }
});

it('restores a full backup into another child without ID collisions or changing the source child', async () => {
  const f = await fixture();
  try {
    const firstWords = (await f.repository.load()).words;
    await f.repository.saveAudio(firstWords[0], new Blob([new Uint8Array(32).fill(7)], { type: 'audio/wav' }));
    await f.repository.approveAudio((await f.repository.load()).words[0]);
    const original = await f.repository.snapshot(), backup = await decodeBackup(await encodeBackup(original));
    const sibling = await f.repository.createProfile('Sibling'); f.repository.activateProfile(sibling.id);
    await f.repository.replaceSnapshot(backup);
    const cloned = await f.repository.snapshot();
    expect(cloned.sessions[0].id).not.toBe(original.sessions[0].id); expect(cloned.events[0].eventId).not.toBe(original.events[0].eventId);
    expect(cloned.audio[0].id).not.toBe(original.audio[0].id); expect(cloned.events[0].sessionId).toBe(cloned.sessions[0].id);
    expect(cloned.words.find(word => word.id === cloned.audio[0].wordId)?.audioRef).toBe(cloned.audio[0].id);
    await expect(encodeBackup(cloned)).resolves.toBeInstanceOf(Blob);
    expect(await f.repository.snapshot(f.profile.id)).toEqual(original);
    const added = await f.repository.mergeWordPack([{ ...firstWords[0], normalizedText: 'hello', displayText: 'hello', audioRef: null }], true);
    expect(added).toBe(1); expect((await f.repository.snapshot(f.profile.id)).words).toEqual(original.words);
  } finally { await f.cleanup(); }
});

it('pins pending Salvage awards to their originating profile', async () => {
  const f = await fixture();
  try {
    const sibling = await f.repository.createProfile('Sibling'), pending = f.repository.awardSalvage('pending-hit');
    f.repository.activateProfile(sibling.id); await pending;
    expect((await f.repository.progress()).inventory.salvage).toBe(0);
    expect((await f.repository.progress(f.profile.id)).inventory.salvage).toBe(2);
  } finally { await f.cleanup(); }
});

it('rolls back an award when a write throws, then retries the same ID without duplicating Salvage', async () => {
  const f = await fixture();
  try {
    const original = IDBObjectStore.prototype.put; let fail = true;
    const spy = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, value, key) {
      if (this.name === 'inventory' && fail) { fail = false; throw new Error('Simulated write failure'); }
      return original.call(this, value, key);
    });
    try { await expect(f.repository.awardSalvage('retry-hit')).rejects.toThrow('Simulated'); } finally { spy.mockRestore(); }
    expect((await f.repository.snapshot()).salvageAwards?.some(award => award.id === 'retry-hit')).toBe(false);
    expect((await f.repository.awardSalvage('retry-hit')).salvage).toBe(2); expect((await f.repository.awardSalvage('retry-hit')).salvage).toBe(2);
  } finally { await f.cleanup(); }
});

it('refuses to downgrade a future progression version', async () => {
  const f = await fixture();
  try {
    const db = await openDB(f.name); const inventory = { profileId: f.profile.id, lifetimeStars: 77, progressionVersion: progressionVersion + 1 };
    await db.put('inventory', inventory); await expect(f.repository.progress()).rejects.toThrow('newer');
    expect(await db.get('inventory', f.profile.id)).toEqual(inventory); db.close();
  } finally { await f.cleanup(); }
});

it('keeps asynchronous imports, preferences and asset reads bound to their starting profile', async () => {
  const f = await fixture();
  try {
    const sibling = await f.repository.createProfile('Sibling'), originalWord = (await f.repository.load()).words[0];
    await f.repository.saveAudio(originalWord, new Blob([new Uint8Array(32).fill(7)], { type: 'audio/wav' }));
    const importing = f.repository.importWords('hello, planet, rocket', f.profile.timezone), clips = f.repository.audioAssets();
    const preferences = f.repository.updatePreferences({ voiceURI: 'source-voice', pageSpeech: { hangar: false } });
    f.repository.activateProfile(sibling.id); await Promise.all([importing, preferences]);
    expect((await f.repository.snapshot(f.profile.id)).profile.voiceURI).toBe('source-voice');
    expect((await f.repository.load()).profile.voiceURI).not.toBe('source-voice');
    expect(await clips).toHaveLength(1);
    expect((await f.repository.snapshot(f.profile.id)).words.some(word => word.normalizedText === 'hello')).toBe(true);
    expect((await f.repository.load()).words.some(word => word.normalizedText === 'hello')).toBe(false);
    f.repository.activateProfile(f.profile.id);
    const merging = f.repository.mergeWordPack([{ ...originalWord, id: 'imported-orbit', normalizedText: 'orbit', displayText: 'orbit', audioRef: null }], true);
    f.repository.activateProfile(sibling.id); await merging;
    expect((await f.repository.snapshot(f.profile.id)).words.some(word => word.normalizedText === 'orbit')).toBe(true);
    expect((await f.repository.load()).words.some(word => word.normalizedText === 'orbit')).toBe(false);
  } finally { await f.cleanup(); }
});
