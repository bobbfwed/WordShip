import 'fake-indexeddb/auto';
import { deleteDB, openDB } from 'idb';
import { describe, expect, it } from 'vitest';
import { strToU8, unzipSync, zipSync } from 'fflate';
import starter from '../../starter-content.json';
import { IndexedDBProfileRepository, newProfile } from './repository';
import { decodeBackup, encodeBackup, sha256 } from './backups';
import { subjectSettings } from '../learning/subjects';
import { soundEligible } from '../audio/words';
import type { PracticeEvent } from '../learning/records';

describe('subject storage and backups', () => {
  it('upgrades schema 3 without resetting the pilot or adding pretend sound assets', async () => {
    const name = crypto.randomUUID(), profile = { ...newProfile(), nickname: 'Previous pilot' };
    const word = { ...starter.words[0], priority: 'normal', createdAt: profile.createdAt, introducedDate: '2026-10-10' };
    const old = await openDB(name, 3, { upgrade(db) {
      db.createObjectStore('profiles', { keyPath: 'id' }); db.createObjectStore('words', { keyPath: 'id' }).createIndex('normalizedText', 'normalizedText', { unique: true });
      db.createObjectStore('events', { keyPath: 'eventId' }).createIndex('decision', ['profileId', 'sessionId', 'promptId', 'attemptIndex']);
      for (const [store, key] of [['grants', 'grantKey'], ['inventory', 'profileId'], ['sessions', 'id'], ['audio', 'id']]) db.createObjectStore(store, { keyPath: key });
    } });
    await old.put('profiles', profile); await old.put('words', word); await old.put('inventory', { profileId: profile.id, lifetimeStars: 7 }); old.close();
    const repository = new IndexedDBProfileRepository(name); expect(await repository.load()).toEqual({ profile, words: [{ ...word, profileId: profile.id }] });
    expect((await repository.progress()).inventory.lifetimeStars).toBe(7);
    const sounds = await repository.phonicsItems(); expect(sounds).toHaveLength(6); expect(sounds.every(item => !item.enabled && !item.approved && item.audioRef === null)).toBe(true);
    await repository.close(); await deleteDB(name);
  });
  it('keeps uploaded sounds gated until approved, resets approval on replacement, and rejects stale approval', async () => {
    const name = crypto.randomUUID(), repository = new IndexedDBProfileRepository(name); await repository.load();
    const item = (await repository.phonicsItems())[0]; expect(soundEligible(item, [])).toBe(false);
    await expect(repository.approveSound(item)).rejects.toThrow('Upload');
    await repository.uploadSound(item, new Blob([new Uint8Array(24)], { type: 'audio/wav' }));
    const uploaded = (await repository.phonicsItems())[0]; expect(uploaded).toMatchObject({ approved: false, enabled: false });
    await expect(repository.savePhonics({ ...uploaded, approved: true, enabled: true })).rejects.toThrow('Preview');
    await repository.approveSound(uploaded); const approved = (await repository.phonicsItems())[0]; expect(soundEligible(approved, await repository.audioAssets())).toBe(true);
    await expect(repository.savePhonics({ ...approved, allowedGraphemes: ['m', 'mm'] })).rejects.toThrow('mapping');
    await repository.uploadSound(approved, new Blob([new Uint8Array(32)], { type: 'audio/wav' }));
    expect(soundEligible((await repository.phonicsItems())[0], await repository.audioAssets())).toBe(false);
    await expect(repository.approveSound(approved)).rejects.toThrow('Upload');
    await repository.close(); await deleteDB(name);
  });
  it('round-trips sound mappings/clips and math evidence; restores old v1 ZIPs with sounds disabled', async () => {
    const name = crypto.randomUUID(), repository = new IndexedDBProfileRepository(name), { profile } = await repository.load();
    await repository.saveProfile({ ...profile, subjectMode: 'math', subjects: { ...subjectSettings(), mathMax: 5 } });
    await repository.uploadSound((await repository.phonicsItems())[0], new Blob([new Uint8Array(24).fill(4)], { type: 'audio/wav' }));
    await repository.approveSound((await repository.phonicsItems())[0]);
    const now = new Date().toISOString(); await repository.saveSession({ id: 'math-session', profileId: profile.id, seed: 1, plannedSubjects: ['math'], activeDurationMs: 3000, startedAt: now, endedAt: now, endReason: 'finished_early', completedPromptCount: 1 });
    const event: PracticeEvent = { eventId: 'fact', promptId: 'question', profileId: profile.id, deviceId: 'fixture', sessionId: 'math-session', contentId: 'math:addition:3:4', subject: 'math', phase: 'choice', attemptIndex: 0, choice: '7', firstChoice: true, priorHelp: false, replayCount: 0, inputMode: 'precision', outcome: 'independent_correct', timestamp: now, activeMs: 500 };
    await repository.savePractice(event, true); const original = await repository.snapshot();
    const decoded = await decodeBackup(await encodeBackup(original)); expect({ ...decoded, audio: [] }).toEqual({ ...original, audio: [] });
    await expect(encodeBackup({ ...original, words: original.words.map((word, index) => index ? word : { ...word, id: 'math:addition:3:4' }) })).rejects.toThrow('namespaces');
    expect(await decoded.audio[0].blob.arrayBuffer()).toEqual(await original.audio[0].blob.arrayBuffer());
    const empty = { ...original, audio: [], phonics: original.phonics.map(sound => ({ ...sound, enabled: false, approved: false, audioRef: null })) };
    const files = unzipSync(new Uint8Array(await (await encodeBackup(empty)).arrayBuffer()));
    const save = JSON.parse(new TextDecoder().decode(files['save.json'])); delete save.phonics; delete save.profile.subjects; delete save.profile.subjectMode;
    files['save.json'] = strToU8(JSON.stringify(save));
    // A v1 save predates math; keep this fixture a words-only empty ledger.
    save.events = []; save.sessions = []; save.grants = []; save.inventory.lifetimeStars = 0; files['save.json'] = strToU8(JSON.stringify(save));
    const manifest = JSON.parse(new TextDecoder().decode(files['manifest.json'])); manifest.version = 1; manifest.databaseVersion = 3; manifest.saveHash = await sha256(files['save.json']); files['manifest.json'] = strToU8(JSON.stringify(manifest));
    const old = await decodeBackup(new Blob([zipSync(files, { level: 0 })])); expect(old.phonics).toHaveLength(6); expect(old.phonics.every(sound => !sound.enabled && !sound.approved)).toBe(true);
    await repository.replaceSnapshot(decoded); expect((await repository.progress()).events).toEqual([event]);
    await repository.close(); await deleteDB(name);
  });
});
