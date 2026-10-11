import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { deleteDB } from 'idb';
import { IndexedDBProfileRepository } from './repository';

describe('IndexedDB profile repository', () => {
  it('imports the seven starter words once and preserves introduction dates on reload', async () => {
    const name = `wordship-test-${crypto.randomUUID()}`;
    let now = new Date('2026-10-10T12:00:00Z');
    const repository = new IndexedDBProfileRepository(name, () => now);
    const first = await repository.load();
    expect(first.words.map(word => word.displayText).sort()).toEqual(['black', 'class', 'kids', 'plug', 'put', 'rug', 'what']);
    now = new Date('2026-11-10T12:00:00Z');
    const second = await repository.load();
    expect(second.words).toEqual(first.words);
    await repository.close(); await deleteDB(name);
  });

  it('persists nickname, voice consent, and preview approval through a new connection', async () => {
    const name = `wordship-test-${crypto.randomUUID()}`;
    const repository = new IndexedDBProfileRepository(name);
    const { profile } = await repository.load();
    const changed = { ...profile, nickname: 'Finnick', voiceURI: 'test-local-voice', remoteVoiceConsent: false, sampleReviewed: true };
    await repository.saveProfile(changed);
    await repository.close();
    const reopened = new IndexedDBProfileRepository(name);
    expect((await reopened.load()).profile).toEqual(changed);
    await reopened.close(); await deleteDB(name);
  });

  it('serializes simultaneous first loads without duplicate seeds', async () => {
    const name = `wordship-test-${crypto.randomUUID()}`;
    const first = new IndexedDBProfileRepository(name);
    const second = new IndexedDBProfileRepository(name);
    const results = await Promise.all([first.load(), second.load()]);
    expect(results[0]).toEqual(results[1]);
    expect(results[0].words).toHaveLength(7);
    await first.close(); await second.close(); await deleteDB(name);
  });
});
