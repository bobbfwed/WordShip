import 'fake-indexeddb/auto';
import { deleteDB, openDB } from 'idb';
import { describe, expect, it } from 'vitest';
import { IndexedDBProfileRepository, newProfile } from './repository';
import starter from '../../starter-content.json';

describe('IndexedDB migrations', () => {
  it('retries database open after a future-version failure is removed', async () => {
    const name = `wordship-future-${crypto.randomUUID()}`;
    // VersionError arrives asynchronously on the request. A synchronous throw
    // would leave no cached promise and would not exercise this regression.
    const future = await openDB(name, 7);
    future.close();
    const repository = new IndexedDBProfileRepository(name);
    await expect(repository.load()).rejects.toMatchObject({ name: 'VersionError' });
    await deleteDB(name); // Remove only this empty synthetic future-version fixture.
    const loaded = await repository.load();
    expect(loaded.profile.id).toBe('local-player');
    expect(loaded.words).toHaveLength(starter.words.length);
    await repository.close();
    await deleteDB(name);
  });

  it('upgrades a representative pre-profile schema-3 save without losing evidence, rewards, or audio', async () => {
    const name = `wordship-schema3-${crypto.randomUUID()}`;
    const profile = { ...newProfile(new Date('2026-03-04T12:00:00Z'), 'local-player'), nickname: 'Legacy pilot' };
    const word = { ...starter.words[0], profileId: undefined, priority: 'focus', introducedDate: '2026-02-01', createdAt: '2026-02-01T12:00:00Z' };
    const old = await openDB(name, 3, { upgrade(db) {
      db.createObjectStore('profiles', { keyPath: 'id' });
      db.createObjectStore('words', { keyPath: 'id' }).createIndex('normalizedText', 'normalizedText', { unique: true });
      db.createObjectStore('events', { keyPath: 'eventId' }).createIndex('decision', ['profileId', 'sessionId', 'promptId', 'attemptIndex']);
      for (const [store, key] of [['grants', 'grantKey'], ['inventory', 'profileId'], ['sessions', 'id'], ['audio', 'id']]) db.createObjectStore(store, { keyPath: key });
    } });
    const event = { eventId: 'legacy-event', profileId: profile.id, deviceId: 'old-device', sessionId: 'legacy-session', promptId: 'legacy-prompt',
      contentId: word.id, subject: 'words', phase: 'choice', attemptIndex: 0, choice: 'class', firstChoice: true, priorHelp: false,
      replayCount: 0, inputMode: 'keyboard', outcome: 'independent_correct', timestamp: '2026-02-02T12:00:00Z', activeMs: 1200 };
    const bytes = new Uint8Array([11, 22, 33, 44]);
    await old.put('profiles', profile); await old.put('words', word); await old.put('events', event);
    await old.put('grants', { grantKey: JSON.stringify([profile.id, 'legacy-session', 'legacy-prompt']), profileId: profile.id, sessionId: 'legacy-session', promptId: 'legacy-prompt', stars: 1, createdAt: event.timestamp });
    await old.put('inventory', { profileId: profile.id, lifetimeStars: 9, salvage: 3, progressionVersion: 4 });
    await old.put('sessions', { id: 'legacy-session', profileId: profile.id, seed: 4, plannedSubjects: ['words'], activeDurationMs: 9000, startedAt: event.timestamp, endedAt: event.timestamp, endReason: 'finished_early', completedPromptCount: 1 });
    await old.put('audio', { id: 'legacy-audio', wordId: word.id, blob: new Blob([bytes], { type: 'audio/wav' }), mimeType: 'audio/wav', hash: 'legacy-hash', transcript: 'class', approved: true });
    old.close();

    const repository = new IndexedDBProfileRepository(name);
    expect((await repository.load()).profile).toEqual(profile);
    const progress = await repository.progress();
    expect(progress.events).toHaveLength(1);
    expect(progress.events[0]).toMatchObject({ eventId: 'legacy-event', profileId: profile.id, contentId: word.id });
    expect(progress.inventory).toMatchObject({ lifetimeStars: 9, salvage: 3 });
    expect(await repository.audioAssets()).toMatchObject([{ id: 'legacy-audio', wordId: word.id, transcript: 'class' }]);
    const audio = (await repository.audioAssets())[0];
    expect([...new Uint8Array(await audio.blob.arrayBuffer())]).toEqual([...bytes]);
    await repository.close(); await deleteDB(name);
  });
});
