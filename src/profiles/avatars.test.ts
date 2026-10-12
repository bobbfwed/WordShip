import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { deleteDB, openDB } from 'idb';
import { describe, expect, it } from 'vitest';
import starter from '../../starter-content.json';
import { defaultAvatar, readProfileImage, validateAvatar, validateProfilePng, PROFILE_IMAGE_LIMIT, type ProfileAvatar } from './avatars';
import { IndexedDBProfileRepository, newProfile } from '../storage/repository';
import { decodeBackup, encodeBackup } from '../storage/backups';

const png = new Uint8Array(readFileSync('tests/fixtures/profile-128.png'));
const wrongSize = new Uint8Array(readFileSync('tests/fixtures/profile-64.png'));
const upload = (): Promise<ProfileAvatar> => readProfileImage(new Blob([png], { type: 'image/png' }));

describe('profile images', () => {
  it('accepts an actual 128-square PNG and rejects wrong dimensions, types, oversized and damaged files', async () => {
    const avatar = await upload(); expect(avatar.kind).toBe('upload'); expect(validateAvatar(avatar)).toEqual(avatar);
    await expect(readProfileImage(new Blob([wrongSize], { type: 'image/png' }))).rejects.toThrow('128 × 128');
    await expect(readProfileImage(new Blob([png], { type: 'image/jpeg' }))).rejects.toThrow('PNG');
    await expect(readProfileImage(new Blob([new Uint8Array(PROFILE_IMAGE_LIMIT + 1)], { type: 'image/png' }))).rejects.toThrow('128 KB');
    const damaged = png.slice(); damaged[45] ^= 1;
    expect(() => validateProfilePng(damaged)).toThrow('damaged');
    expect(() => validateProfilePng(png.slice(0, -12))).toThrow();
    expect(() => validateProfilePng(new Uint8Array(100))).toThrow();
  });

  it('requires known badge choices, one uppercase letter and bounded inline PNG data', () => {
    const badge = { ...defaultAvatar('pilot'), letter: 'Z' };
    expect(validateAvatar(badge)).toEqual(badge);
    for (const patch of [{ letter: 'AB' }, { letter: 'a' }, { shape: 'unknown' }, { color: '#fff' }, { extra: true }])
      expect(() => validateAvatar({ ...badge, ...patch })).toThrow();
    for (const value of [null, [], { kind: 'upload', dataUrl: 'https://example.com/image.png' },
      { kind: 'upload', dataUrl: 'data:image/svg+xml;base64,AAAA' }, { kind: 'upload', dataUrl: 'data:image/png;base64,!!==' }]) expect(() => validateAvatar(value)).toThrow();
  });

  it('keeps images scoped to a profile, survives reopening and protects them from stale settings saves and progress resets', async () => {
    const name = `avatars-${crypto.randomUUID()}`, repository = new IndexedDBProfileRepository(name);
    try {
      const first = (await repository.load()).profile, second = await repository.createProfile('Second');
      const image = await upload();
      await repository.updateProfileAvatar(first.id, image);
      await repository.saveProfile({ ...first, nickname: 'First' }); // A settings form opened before the image edit.
      await repository.resetProfile({ adventureProgress: true, salvageProgress: true }, first.id);
      const profiles = await repository.listProfiles();
      expect(profiles.find(profile => profile.id === first.id)).toMatchObject({ nickname: 'First', avatar: image });
      expect(profiles.find(profile => profile.id === second.id)?.avatar).toEqual(second.avatar);
      await expect(repository.updateProfileAvatar(second.id, { kind: 'upload', dataUrl: 'broken' })).rejects.toThrow();
      expect((await repository.listProfiles()).find(profile => profile.id === second.id)?.avatar).toEqual(second.avatar);
      await repository.close();
      const reopened = new IndexedDBProfileRepository(name);
      try { expect((await reopened.load()).profile.avatar).toEqual(image); } finally { await reopened.close(); }
    } finally { await repository.close(); await deleteDB(name); }
  });

  it('round-trips uploads and badges in a full backup while preserving another profile', async () => {
    const name = `avatar-backup-${crypto.randomUUID()}`, repository = new IndexedDBProfileRepository(name);
    try {
      const first = (await repository.load()).profile, sibling = await repository.createProfile('Sibling');
      const image = await upload(); await repository.updateProfileAvatar(first.id, image);
      const snapshot = await repository.snapshot(), restored = await decodeBackup(await encodeBackup(snapshot));
      expect(restored.profile.avatar).toEqual(image);
      await repository.updateProfileAvatar(first.id, { kind: 'badge', shape: 'rocket', color: 'coral', letter: 'R' });
      await repository.replaceSnapshot(restored);
      expect((await repository.load()).profile.avatar).toEqual(image);
      expect((await repository.listProfiles()).find(profile => profile.id === sibling.id)?.avatar).toEqual(sibling.avatar);
      repository.activateProfile(sibling.id);
      const badgeBackup = await decodeBackup(await encodeBackup(await repository.snapshot()));
      expect(badgeBackup.profile.avatar).toEqual(sibling.avatar);
      await expect(encodeBackup({ ...snapshot, profile: { ...first, avatar: { kind: 'upload', dataUrl: 'data:image/png;base64,AAAA' } } })).rejects.toThrow();
    } finally { await repository.close(); await deleteDB(name); }
  });

  it('migrates schema-4 profile content through native cursors without requiring an avatar', async () => {
    const name = `avatar-legacy-${crypto.randomUUID()}`, { avatar: _avatar, ...legacyProfile } = newProfile();
    const db = await openDB(name, 4, { upgrade(database, _old, _new, transaction) {
      for (const [store, key] of [['profiles', 'id'], ['words', 'id'], ['events', 'eventId'], ['grants', 'grantKey'], ['inventory', 'profileId'], ['sessions', 'id'], ['audio', 'id'], ['phonics', 'id']]) database.createObjectStore(store, { keyPath: key });
      transaction.objectStore('words').createIndex('normalizedText', 'normalizedText', { unique: true });
      transaction.objectStore('events').createIndex('decision', ['profileId', 'sessionId', 'promptId', 'attemptIndex']);
    } });
    await db.put('profiles', legacyProfile);
    await db.put('words', { ...starter.words[0], introducedDate: '2026-01-01', createdAt: new Date().toISOString() });
    const sound = starter.proposedPhonicsItems[0];
    await db.put('phonics', { id: sound.id, soundId: sound.soundId, parentLabel: sound.parentLabel, allowedGraphemes: sound.allowedGraphemes, enabled: false, audioRef: null, approved: false });
    db.close();
    const repository = new IndexedDBProfileRepository(name);
    try {
      const saved = await repository.load(); expect(saved.profile.avatar).toBeUndefined(); expect(defaultAvatar(saved.profile.id).kind).toBe('badge');
      expect(saved.words).toHaveLength(1); expect(saved.words[0].profileId).toBe(legacyProfile.id);
      expect((await repository.phonicsItems())[0].profileId).toBe(legacyProfile.id);
    } finally { await repository.close(); await deleteDB(name); }
  });
});
