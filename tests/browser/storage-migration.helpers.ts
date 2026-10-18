import type { Page } from '@playwright/test';

export async function seedLegacyDatabase(page: Page, version: 3 | 5) {
  await page.evaluate(async version => {
    const request = indexedDB.open('wordship', version);
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      request.onupgradeneeded = () => {
        const upgradeDb = request.result;
        upgradeDb.createObjectStore('profiles', { keyPath: 'id' });
        const words = upgradeDb.createObjectStore('words', { keyPath: 'id' });
        if (version === 3) words.createIndex('normalizedText', 'normalizedText', { unique: true });
        else words.createIndex('byProfileWord', ['profileId', 'normalizedText'], { unique: true });
        upgradeDb.createObjectStore('events', { keyPath: 'eventId' }).createIndex('decision', ['profileId', 'sessionId', 'promptId', 'attemptIndex']);
        for (const [store, key] of [['grants', 'grantKey'], ['inventory', 'profileId'], ['sessions', 'id'], ['audio', 'id']] as const)
          upgradeDb.createObjectStore(store, { keyPath: key });
        if (version >= 5) {
          const sounds = upgradeDb.createObjectStore('phonics', { keyPath: 'id' }); sounds.createIndex('profile', 'profileId');
          const logs = upgradeDb.createObjectStore('playLogs', { keyPath: 'id' }); logs.createIndex('profile', 'profileId');
          const awards = upgradeDb.createObjectStore('salvageAwards', { keyPath: 'id' }); awards.createIndex('profile', 'profileId');
        }
      };
      request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    const timestamp = '2026-02-03T12:00:00.000Z';
    const oldPilot = { id: 'local-player', nickname: version === 3 ? 'Schema three pilot' : 'Schema five pilot', createdAt: timestamp, timezone: 'UTC', voiceURI: '', remoteVoiceConsent: false, sampleReviewed: false };
    const isolatedPilot = { ...oldPilot, id: 'isolated-pilot', nickname: 'Other pilot' };
    const bytes = new Uint8Array([3, 1, 4, 1, 5, 9, 2, 6, 5, 3, 5, 8, 9, 7, 9, 3]);
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(value => value.toString(16).padStart(2, '0')).join('');
    const tx = db.transaction(['profiles', 'words', 'events', 'grants', 'inventory', 'sessions', 'audio'], 'readwrite');
    tx.objectStore('profiles').put(oldPilot); tx.objectStore('profiles').put(isolatedPilot);
    const legacyWord = { id: 'legacy-class', profileId: version === 3 ? undefined : oldPilot.id, normalizedText: 'class', displayText: 'class', introducedDate: '2026-01-15', priority: 'focus', active: true, source: 'parent', tags: [], audioRef: 'legacy-class-audio', audioStatus: 'approved_recording', pronunciationOverride: null, phonicsMetadataRef: null, createdAt: timestamp };
    tx.objectStore('words').put(legacyWord);
    if (version === 5) tx.objectStore('words').put({ ...legacyWord, id: 'isolated-class', profileId: isolatedPilot.id, audioRef: null, audioStatus: 'needs_preview_or_approved_clip' });
    tx.objectStore('events').put({ eventId: 'legacy-evidence', profileId: oldPilot.id, deviceId: 'legacy-device', sessionId: 'legacy-session', promptId: 'legacy-prompt', contentId: legacyWord.id, subject: 'words', phase: 'choice', attemptIndex: 0, choice: 'class', firstChoice: true, priorHelp: false, replayCount: 0, inputMode: 'keyboard', outcome: 'independent_correct', timestamp, activeMs: 1250 });
    tx.objectStore('grants').put({ grantKey: JSON.stringify([oldPilot.id, 'legacy-session', 'legacy-prompt']), profileId: oldPilot.id, sessionId: 'legacy-session', promptId: 'legacy-prompt', stars: 1, createdAt: timestamp });
    tx.objectStore('inventory').put({ profileId: oldPilot.id, lifetimeStars: 12, salvage: 7, progressionVersion: 4,
      loadout: { hull: 'scout', wings: 'classic', paint: 'sunrise', trail: 'gold', decal: 'none', weapon: 'pulse', map: 'starfield' } });
    tx.objectStore('inventory').put({ profileId: isolatedPilot.id, lifetimeStars: 2, salvage: 1, progressionVersion: 4 });
    tx.objectStore('sessions').put({ id: 'legacy-session', profileId: oldPilot.id, seed: 9, plannedSubjects: ['words'], activeDurationMs: 5000, startedAt: timestamp, endedAt: timestamp, endReason: 'finished_early', completedPromptCount: 1 });
    tx.objectStore('audio').put({ id: 'legacy-class-audio', wordId: legacyWord.id, blob: new Blob([bytes], { type: 'audio/wav' }), mimeType: 'audio/wav', hash, transcript: 'class', approved: true });
    await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); });
    db.close();
  }, version);
}

export async function readMigratedRows(page: Page) {
  return page.evaluate(async () => {
    const open = indexedDB.open('wordship');
    const db = await new Promise<IDBDatabase>((resolve, reject) => { open.onsuccess = () => resolve(open.result); open.onerror = () => reject(open.error); });
    const read = (store: string) => new Promise<any[]>((resolve, reject) => {
      const request = db.transaction(store).objectStore(store).getAll(); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    const [profiles, words, events, grants, inventory, sessions, audio] = await Promise.all(['profiles', 'words', 'events', 'grants', 'inventory', 'sessions', 'audio'].map(read));
    const audioBytes = audio.map(async item => [...new Uint8Array(await item.blob.arrayBuffer())]);
    const bytes = await Promise.all(audioBytes); const schemaVersion = db.version; db.close();
    return { schemaVersion, profiles, words, events, grants, inventory, sessions,
      audio: audio.map(({ blob: _blob, ...item }, index) => ({ ...item, bytes: bytes[index] })) };
  });
}
