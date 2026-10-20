import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { deleteDB, openDB } from 'idb';
import { IndexedDBProfileRepository, newProfile, type Word } from './repository';
import type { PracticeEvent } from '../learning/records';
import { summarizePractice } from '../learning/review';
import { seededRandom, weightFactors, WordScheduler } from '../learning/words';
import { resolveLoadout } from '../learning/progression';

describe('IndexedDB profile repository', () => {
  it('merges concurrent voice and page preferences without losing mission settings', async () => {
    const name = `wordship-test-${crypto.randomUUID()}`;
    const first = new IndexedDBProfileRepository(name), second = new IndexedDBProfileRepository(name);
    const { profile } = await first.load();
    await first.saveProfile({ ...profile, nickname: 'Finnick', missionMinutes: 2 });
    await Promise.all([
      first.updatePreferences({ pageSpeech: { hangar: false } }),
      second.updatePreferences({ voiceURI: 'local-b', pageSpeech: { mission: false } }),
      first.updatePreferences({ remoteVoiceConsent: true, pageSpeech: { parent: false } }),
    ]);
    expect((await second.load()).profile).toMatchObject({ nickname: 'Finnick', missionMinutes: 2,
      voiceURI: 'local-b', remoteVoiceConsent: true, pageSpeech: { hangar: false, mission: false, parent: false } });
    await first.close(); await second.close(); await deleteDB(name);
  });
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
  it('returns only newly imported default-TTS words for immediate narration', async () => {
    const name = `wordship-test-${crypto.randomUUID()}`, repository = new IndexedDBProfileRepository(name);
    const { profile } = await repository.load();
    const added = await repository.importWordsWithResult('class, rocket', profile.timezone);
    expect(added.map(word => word.displayText)).toEqual(['rocket']);
    expect(added[0].audioStatus).toBe('approved_tts:default');
    expect(await repository.importWordsWithResult('rocket', profile.timezone)).toEqual([]);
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

describe('practice and content transactions', () => {
  it('unlocks from committed rewards, rejects locked equipment, and preserves stars and outfit across concurrent saves and reopen', async () => {
    const name = `wordship-test-${crypto.randomUUID()}`, repository = new IndexedDBProfileRepository(name);
    const { profile, words } = await repository.load();
    const second = new IndexedDBProfileRepository(name);
    const outfit = { ...resolveLoadout(undefined, 0), paint: 'palette.firecracker', trail: 'trail.ice-spray' };
    await expect(repository.equipLoadout(outfit)).rejects.toThrow('not unlocked');
    expect((await repository.progress()).inventory.lifetimeStars).toBe(0);
    const base: PracticeEvent = { eventId: 'reward', profileId: profile.id, deviceId: 'test', sessionId: 'mission',
      promptId: 'prompt', contentId: words[0].id, subject: 'words', phase: 'assist', attemptIndex: 0,
      choice: words[0].normalizedText, firstChoice: false, priorHelp: true, replayCount: 0, inputMode: 'precision',
      outcome: 'modeled_completion', timestamp: new Date().toISOString(), activeMs: 0 };
    for (let i = 0; i < 5; i++) await repository.savePractice({ ...base, eventId: `reward-${i}`, promptId: `prompt-${i}` }, true);
    await repository.setSalvage(6);
    await Promise.all([
      repository.equipLoadout(outfit),
      second.savePractice(base, true),
      second.updatePreferences({ pageSpeech: { hangar: false } }),
    ]);
    await second.savePractice({ ...base, eventId: 'duplicate' }, true);
    const snapshot = await repository.progress();
    expect(snapshot.inventory).toMatchObject({ lifetimeStars: 6, loadout: outfit });
    await repository.importWords('black, hello', profile.timezone);
    await repository.close(); await second.close();
    const reopened = new IndexedDBProfileRepository(name);
    expect((await reopened.progress()).inventory).toEqual(snapshot.inventory);
    expect((await reopened.load()).profile.pageSpeech?.hangar).toBe(false);
    await expect(reopened.equipLoadout({ ...outfit, weapon: 'weapon.prism-lance' })).rejects.toThrow('not unlocked');
    expect((await reopened.progress()).inventory).toEqual(snapshot.inventory);
    await reopened.close(); await deleteDB(name);
  });
  it('reconstructs review dates and target weights after reopening an existing schema-3 save', async () => {
    const name = `wordship-test-${crypto.randomUUID()}`, repository = new IndexedDBProfileRepository(name);
    const { profile, words } = await repository.load();
    await repository.saveProfile({ ...profile, timezone: 'America/Los_Angeles' });
    for (let i = 0; i < 6; i++) {
      const event: PracticeEvent = { eventId: `readiness-${i}`, profileId: profile.id, deviceId: 'test',
        sessionId: `mission-${Math.floor(i / 2)}`, promptId: `prompt-${i}`, contentId: words[0].id,
        subject: 'words', phase: 'choice', attemptIndex: 0, choice: words[0].normalizedText,
        firstChoice: true, priorHelp: false, replayCount: 0, inputMode: 'precision', outcome: 'independent_correct',
        timestamp: `2026-10-${i < 4 ? '09' : '10'}T12:00:0${i}Z`, activeMs: 1000 };
      await repository.savePractice(event, true);
    }
    await repository.close();
    const reopened = new IndexedDBProfileRepository(name);
    const progress = await reopened.progress();
    const restored = summarizePractice(progress.events, 'America/Los_Angeles');
    expect(restored).toMatchObject({ status: 'Ready for review', reviewDueAt: '2026-10-11', reviewStage: 0 });
    expect(weightFactors(words[0], '2026-10-11', restored).reviewDue).toBe(2);
    expect(progress.inventory.lifetimeStars).toBe(6);
    // Re-pasting and parent date/priority edits change weight, preserving review evidence.
    await reopened.importWords(words[0].normalizedText, profile.timezone);
    await reopened.saveWord({ ...words[0], priority: 'focus', introducedDate: '2026-09-01' });
    const edited = (await reopened.load()).words.find(word => word.id === words[0].id)!;
    expect(weightFactors(edited, '2026-10-11', restored)).toMatchObject({ recency: 1, priority: 3, reviewDue: 2, weight: 6 });
    expect((await reopened.progress()).events).toEqual(progress.events);
    const run = new WordScheduler([edited], new Set(), seededRandom(42), '2026-10-11', progress.events, profile.timezone);
    expect(run.next().modeled).toBe(true); // One-word review remains teaching-only.
    await reopened.close(); await deleteDB(name);
  });
  it('keeps uploaded audio local and unapproved while default TTS remains available', async () => {
    const name = `wordship-test-${crypto.randomUUID()}`, repository = new IndexedDBProfileRepository(name);
    const { words } = await repository.load();
    const clip = new Blob([new Uint8Array(32)], { type: 'audio/wav' });
    await repository.saveAudio(words[0], clip);
    const saved = (await repository.load()).words[0], assets = await repository.audioAssets();
    expect(saved.audioStatus).toBe('approved_tts:default'); expect(assets[0].approved).toBe(false);
    expect(assets[0].wordId).toBe(saved.id); expect(assets[0].hash).toHaveLength(64);
    expect(await assets[0].blob.arrayBuffer()).toEqual(await clip.arrayBuffer());
    await repository.approveAudio(saved);
    expect((await repository.audioAssets())[0].approved).toBe(true);
    expect((await repository.load()).words[0].audioStatus).toBe('approved_recording');
    await expect(repository.saveAudio(saved, new Blob(['<html>'], { type: 'text/html' }))).rejects.toThrow('Choose a WAV');
    await repository.close(); await deleteDB(name);
  });
  it('rejects approval when a replacement recording was uploaded after the preview', async () => {
    const name = `wordship-test-${crypto.randomUUID()}`, repository = new IndexedDBProfileRepository(name);
    const { words } = await repository.load(), word = words[0];
    await repository.saveAudio(word, new Blob([new Uint8Array(32)], { type: 'audio/wav' }));
    const previewed = (await repository.load()).words.find(entry => entry.id === word.id)!;

    // Replacing the upload changes its ID even though the word and transcript are unchanged.
    await repository.saveAudio(previewed, new Blob([new Uint8Array(48)], { type: 'audio/wav' }));
    const replacement = (await repository.load()).words.find(entry => entry.id === word.id)!;
    expect(replacement.audioRef).not.toBe(previewed.audioRef);
    await expect(repository.approveAudio(previewed)).rejects.toThrow('Upload and preview the current recording first.');
    expect((await repository.audioAssets()).filter(asset => asset.approved)).toHaveLength(0);

    // A corrupt empty blob must not be approved even if its reference still matches.
    const db = await openDB(name), tx = db.transaction('audio', 'readwrite');
    const asset = await tx.store.get(replacement.audioRef!);
    await tx.store.put({ ...asset!, blob: new Blob([], { type: 'audio/wav' }) });
    await tx.done; db.close();
    await expect(repository.approveAudio(replacement)).rejects.toThrow('Upload and preview the current recording first.');
    expect((await repository.audioAssets()).filter(asset => asset.approved)).toHaveLength(0);
    await repository.close(); await deleteDB(name);
  });
  it('keeps an explicit pronunciation flag when a replacement recording is uploaded', async () => {
    const name = `wordship-test-${crypto.randomUUID()}`, repository = new IndexedDBProfileRepository(name);
    const { words } = await repository.load(), word = { ...words[0], audioStatus: 'needs_review' };
    await repository.saveWord(word);
    await repository.saveAudio(word, new Blob([new Uint8Array(32)], { type: 'audio/wav' }));
    expect((await repository.load()).words.find(entry => entry.id === word.id)?.audioStatus).toBe('needs_review');
    expect((await repository.audioAssets())[0].approved).toBe(false);
    await repository.close(); await deleteDB(name);
  });
  it('migrates a version-1 save without replacing profile or word history', async () => {
    const name = `wordship-test-${crypto.randomUUID()}`;
    const previous = await openDB(name, 1, { upgrade(db) {
      db.createObjectStore('profiles', { keyPath: 'id' });
      db.createObjectStore('words', { keyPath: 'id' }).createIndex('normalizedText', 'normalizedText', { unique: true });
    } });
    const profile = { ...newProfile(), nickname: 'Existing pilot' };
    await previous.put('profiles', profile);
    const word = { id: 'existing-black', normalizedText: 'black', introducedDate: '2026-09-01', createdAt: '2026-09-01T12:00:00Z' };
    await previous.put('words', word); previous.close();
    const repository = new IndexedDBProfileRepository(name);
    expect((await repository.load()).profile).toEqual(profile);
    expect((await repository.load()).words).toEqual([{ ...word, profileId: profile.id }]);
    expect((await repository.progress()).events).toEqual([]);
    await repository.close(); await deleteDB(name);
  });

  it('preserves existing words when pasted again', async () => {
    const name = `wordship-test-${crypto.randomUUID()}`, repository = new IndexedDBProfileRepository(name);
    const first = await repository.load();
    expect(await repository.importWords('black, black, hello', first.profile.timezone)).toBe(1);
    const second = await repository.load();
    expect(second.words.find(word => word.normalizedText === 'black')).toEqual(first.words.find(word => word.normalizedText === 'black'));
    await repository.close(); await deleteDB(name);
  });

  it('commits evidence and at most one reward even across concurrent duplicate resolutions', async () => {
    const name = `wordship-test-${crypto.randomUUID()}`, repository = new IndexedDBProfileRepository(name);
    const { words } = await repository.load();
    const base: PracticeEvent = { eventId: 'event-1', profileId: 'local-player', deviceId: 'test-device', sessionId: 'session', promptId: 'prompt',
      contentId: words[0].id, subject: 'words', phase: 'choice', attemptIndex: 0, choice: words[0].normalizedText,
      firstChoice: true, priorHelp: false, replayCount: 0, inputMode: 'touch', outcome: 'independent_correct', timestamp: new Date().toISOString(), activeMs: 1000 };
    const second = new IndexedDBProfileRepository(name);
    await Promise.all([repository.savePractice(base, true), second.savePractice(base, true), repository.savePractice({ ...base, eventId: 'event-2' }, true)]);
    const progress = await repository.progress();
    expect(progress.inventory.lifetimeStars).toBe(1); expect(progress.events).toHaveLength(1);
    await repository.savePractice({ ...base, eventId: 'wrong', promptId: 'other', outcome: 'independent_incorrect' }, true);
    expect((await repository.progress()).inventory.lifetimeStars).toBe(1);
    await repository.close(); await second.close(); await deleteDB(name);
  });

  it('archives a word while preserving its immutable identity and rejects semantic spelling edits', async () => {
    const name = `wordship-test-${crypto.randomUUID()}`, repository = new IndexedDBProfileRepository(name);
    const { words } = await repository.load();
    await repository.saveWord({ ...words[0], active: false, createdAt: 'changed' });
    const edited = (await repository.load()).words.find(word => word.id === words[0].id)!;
    expect(edited.active).toBe(false); expect(edited.createdAt).toBe(words[0].createdAt);
    await expect(repository.saveWord({ ...edited, normalizedText: 'different' } as Word)).rejects.toThrow('spelling');
    await expect(repository.saveWord({ ...edited, introducedDate: '2026-02-30' })).rejects.toThrow('valid introduction date');
    await repository.close(); await deleteDB(name);
  });

  it('returns practice observations chronologically rather than in UUID order', async () => {
    const name = `wordship-test-${crypto.randomUUID()}`, repository = new IndexedDBProfileRepository(name);
    const { words } = await repository.load();
    const base: PracticeEvent = { eventId: 'z-first', profileId: 'local-player', deviceId: 'test', sessionId: 'session', promptId: 'prompt',
      contentId: words[0].id, subject: 'words', phase: 'choice', attemptIndex: 0, choice: 'wrong', firstChoice: true,
      priorHelp: false, replayCount: 0, inputMode: 'keyboard', outcome: 'independent_incorrect', timestamp: '2026-10-10T12:00:00Z', activeMs: 1000 };
    await repository.savePractice(base, false);
    await repository.savePractice({ ...base, eventId: 'a-last', attemptIndex: 1, firstChoice: false, priorHelp: true,
      outcome: 'assisted_correct', timestamp: '2026-10-10T12:00:05Z' }, true);
    expect((await repository.progress()).events.map(event => event.eventId)).toEqual(['z-first', 'a-last']);
    await repository.close(); await deleteDB(name);
  });
});
