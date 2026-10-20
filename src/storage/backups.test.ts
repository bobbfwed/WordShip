import 'fake-indexeddb/auto';
import { deleteDB } from 'idb';
import { describe, expect, it } from 'vitest';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { IndexedDBProfileRepository } from './repository';
import { decodeBackup, decodeWords, encodeBackup, encodeWords, sha256, wordConflicts, BACKUP_LIMIT } from './backups';
import { resolveLoadout } from '../learning/progression';
import type { PracticeEvent, Session } from '../learning/records';
import { recentConfusions, totalReplays } from '../learning/confusions';
import { subjectSettings } from '../learning/subjects';

async function fixture() {
  const name = `backup-${crypto.randomUUID()}`, repository = new IndexedDBProfileRepository(name);
  const { profile, words } = await repository.load(), now = new Date().toISOString();
  await repository.saveProfile({ ...profile, nickname: 'Saved pilot', missionMinutes: 2, screenShake: false });
  const session: Session = { id: 'mission', profileId: profile.id, seed: 42, plannedSubjects: ['words'],
    activeDurationMs: 1234.56, plannedDurationMs: 120000, startedAt: now, endedAt: now, endReason: 'finish_now', completedPromptCount: 5 };
  await repository.saveSession(session);
  const event: PracticeEvent = { eventId: 'event', profileId: profile.id, deviceId: 'test-device', sessionId: session.id,
    promptId: 'prompt', contentId: words[0].id, subject: 'words', phase: 'assist', attemptIndex: 0,
    choice: words[0].normalizedText, firstChoice: false, priorHelp: true, replayCount: 0, inputMode: 'precision',
    outcome: 'modeled_completion', timestamp: now, activeMs: 234.56 };
  for (let i = 0; i < 5; i++) await repository.savePractice({ ...event, eventId: `event-${i}`, promptId: `prompt-${i}` }, true);
  await repository.setSalvage(6);
  await repository.equipLoadout({ ...resolveLoadout(undefined, 5, [], 6), paint: 'palette.firecracker', paintAccent: 'palette.sky-pilot',
    canopy: 'canopy.glass-drop', nozzle: 'nozzle.single-jet' });
  await repository.saveAudio(words[0], new Blob([new Uint8Array(32).fill(7)], { type: 'audio/wav' }));
  await repository.approveAudio((await repository.load()).words[0]);
  return { repository, name, event, cleanup: async () => { await repository.close(); await deleteDB(name); } };
}

async function mutateBackup(blob: Blob, change: (files: Record<string, Uint8Array>) => Promise<void> | void) {
  const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  await change(files); return new Blob([zipSync(files, { level: 0 })]);
}

describe('portable WordShip backups', () => {
  it('round-trips question plans and counting preferences and rejects inconsistent session totals', async () => {
    const saved = await fixture(), original = await saved.repository.snapshot();
    const composition = [{ subject: 'words' as const, questions: 6 }, { subject: 'math' as const, questions: 2 }];
    const snapshot = { ...original, profile: { ...original.profile, missionComposition: composition, subjects: { ...subjectSettings(), mathVisuals: false } },
      sessions: original.sessions.map(session => ({ ...session, plannedSubjects: ['words', 'math'] as ('words' | 'math')[], plannedQuestionCount: 8, plannedComposition: composition })) };
    const restored = await decodeBackup(await encodeBackup(snapshot));
    expect(restored.profile.missionComposition).toEqual(composition); expect(restored.profile.subjects!.mathVisuals).toBe(false);
    expect(restored.sessions[0]).toMatchObject({ plannedQuestionCount: 8, plannedComposition: composition });
    await expect(encodeBackup({ ...snapshot, sessions: snapshot.sessions.map(session => ({ ...session, plannedQuestionCount: 7 })) })).rejects.toThrow('question plan');
    await expect(encodeBackup({ ...snapshot, profile: { ...snapshot.profile, missionComposition: [{ subject: 'math', questions: 0 }] } })).rejects.toThrow('composition');
    await saved.cleanup();
  });
  it('round-trips settings, fractional time, evidence, grants, outfit and approved audio; restored decisions stay idempotent', async () => {
    const saved = await fixture(); const original = await saved.repository.snapshot();
    const restored = await decodeBackup(await encodeBackup(original));
    expect({ ...restored, audio: [] }).toEqual({ ...original, audio: [] });
    expect(await restored.audio[0].blob.arrayBuffer()).toEqual(await original.audio[0].blob.arrayBuffer());
    expect(restored.audio[0].approved).toBe(true);
    await saved.repository.importWords('hello', original.profile.timezone);
    await saved.repository.replaceSnapshot(restored);
    await saved.repository.savePractice({ ...saved.event, eventId: 'duplicate-after-restore', promptId: 'prompt-0' }, true);
    expect((await saved.repository.progress()).inventory).toEqual(original.inventory);
    await saved.repository.close();
    const reopened = new IndexedDBProfileRepository(saved.name);
    expect((await reopened.load()).words).toEqual(original.words);
    expect((await reopened.load()).profile.missionMinutes).toBe(2);
    expect((await reopened.load()).profile.screenShake).toBe(false);
    await reopened.close(); await saved.cleanup();
  });
  it('preserves a local needs_review word flag through full backup export, import, and restore', async () => {
    const saved = await fixture(), original = await saved.repository.snapshot();
    const flagged = { ...original, words: original.words.map((word, index) => index === 0 ? { ...word, audioStatus: 'needs_review' } : word) };
    const decoded = await decodeBackup(await encodeBackup(flagged));
    expect(decoded.words[0].audioStatus).toBe('needs_review');
    await saved.repository.replaceSnapshot(decoded);
    expect((await saved.repository.load()).words.find(word => word.id === flagged.words[0].id)?.audioStatus).toBe('needs_review');
    await saved.cleanup();
  });
  it('merges word-only metadata by normalized spelling while retaining IDs, age, approval, inventory and evidence unless conflicts are chosen', async () => {
    const saved = await fixture(), original = await saved.repository.snapshot();
    const incoming = original.words.map(word => ({ ...word, id: `incoming-${word.id}`, priority: 'focus' as const, introducedDate: '2026-01-01' }));
    const pack = await decodeWords(encodeWords(incoming), original.profile.timezone);
    expect(wordConflicts(original.words, pack.words)).toHaveLength(7);
    expect(pack.words.find(word => word.normalizedText === original.words[0].normalizedText)?.audioRef).toBeNull();
    await saved.repository.mergeWordPack(pack.words, false);
    expect((await saved.repository.load()).words).toEqual(original.words);
    await saved.repository.mergeWordPack(pack.words, true);
    const current = await saved.repository.snapshot();
    expect(current.words[0]).toMatchObject({ id: original.words[0].id, createdAt: original.words[0].createdAt,
      audioRef: original.words[0].audioRef, audioStatus: 'approved_recording', introducedDate: '2026-01-01', priority: 'focus' });
    expect(current.events).toEqual(original.events); expect(current.inventory).toEqual(original.inventory);
    await saved.cleanup();
  });
  it('rolls back every replaced store on an IndexedDB constraint failure', async () => {
    const saved = await fixture(), original = await saved.repository.snapshot();
    await expect(saved.repository.replaceSnapshot({ ...original, profile: { ...original.profile, nickname: 'Must not save' },
      words: [...original.words, { ...original.words[0], id: 'duplicate-spelling' }] })).rejects.toThrow();
    const current = await saved.repository.snapshot();
    expect({ ...current, audio: [] }).toEqual({ ...original, audio: [] });
    expect(await current.audio[0].blob.arrayBuffer()).toEqual(await original.audio[0].blob.arrayBuffer());
    await saved.cleanup();
  });
  it('retains bundled recording approval when a word-list import inserts a new word', async () => {
    const saved = await fixture(), original = await saved.repository.snapshot();
    const candidate = original.words.find(word => !original.events.some(event => event.contentId === word.id))!;
    const bundled = { ...candidate, audioRef: `bundled-word-${candidate.normalizedText}`, audioStatus: 'approved_recording' };
    const pack = await decodeWords(encodeWords([bundled]), original.profile.timezone);
    await saved.repository.replaceSnapshot({ ...original, words: original.words.filter(word => word.id !== candidate.id) });
    expect(await saved.repository.mergeWordPack(pack.words, false)).toBe(1);
    const imported = (await saved.repository.load()).words.find(word => word.normalizedText === candidate.normalizedText);
    expect(imported).toMatchObject({ audioRef: bundled.audioRef, audioStatus: 'approved_recording' });
    await saved.cleanup();
  });
  it('rejects damaged bytes, unsupported versions, extra paths, compression and invalid reward references before restore', async () => {
    const saved = await fixture(), backup = await encodeBackup(await saved.repository.snapshot());
    const badAudio = await mutateBackup(backup, files => { files['audio/0.bin'][0] ^= 1; });
    await expect(decodeBackup(badAudio)).rejects.toThrow('checksum');
    const badVersion = await mutateBackup(backup, files => {
      const manifest = JSON.parse(new TextDecoder().decode(files['manifest.json'])); manifest.version = 999;
      files['manifest.json'] = strToU8(JSON.stringify(manifest));
    });
    await expect(decodeBackup(badVersion)).rejects.toThrow('version');
    await expect(decodeBackup(await mutateBackup(backup, files => { files['../escape.bin'] = new Uint8Array(12); }))).rejects.toThrow('unmodified');
    await expect(decodeBackup(new Blob([zipSync({ 'save.json': strToU8('compressed '.repeat(1000)) }, { level: 6 })]))).rejects.toThrow('unmodified');
    const invalidBalance = await mutateBackup(backup, async files => {
      const data = JSON.parse(new TextDecoder().decode(files['save.json'])); data.inventory.lifetimeStars++;
      files['save.json'] = strToU8(JSON.stringify(data));
      const manifest = JSON.parse(new TextDecoder().decode(files['manifest.json'])); manifest.saveHash = await sha256(files['save.json']);
      files['manifest.json'] = strToU8(JSON.stringify(manifest));
    });
    await expect(decodeBackup(invalidBalance)).rejects.toThrow('ledger');
    expect((await saved.repository.progress()).inventory.lifetimeStars).toBe(5);
    const huge = new Blob(); Object.defineProperty(huge, 'size', { value: BACKUP_LIMIT + 1 });
    await expect(decodeBackup(huge)).rejects.toThrow('100 MB');
    await saved.cleanup();
  });
  it('rejects spelling/ID collisions atomically during content merge', async () => {
    const saved = await fixture(), original = await saved.repository.snapshot();
    await expect(saved.repository.mergeWordPack([{ ...original.words[0], normalizedText: 'hello', displayText: 'hello' }], true)).rejects.toThrow('different spelling');
    expect((await saved.repository.load()).words).toEqual(original.words); await saved.cleanup();
  });
  it('counts genuine recent first-pick confusions and cumulative replays once per prompt', async () => {
    const saved = await fixture(), wrong = { ...saved.event, outcome: 'independent_incorrect' as const, firstChoice: true, priorHelp: false, choice: 'rug', replayCount: 2 };
    const retry = { ...wrong, eventId: 'retry', attemptIndex: 1, firstChoice: false, priorHelp: true, outcome: 'assisted_correct' as const, replayCount: 3 };
    expect(recentConfusions([wrong, wrong, retry])).toEqual([{ choice: 'rug', count: 1, lastAt: wrong.timestamp }]);
    expect(totalReplays([wrong, wrong, retry])).toBe(3); await saved.cleanup();
  });
});
