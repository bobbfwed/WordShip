import 'fake-indexeddb/auto';
import { deleteDB } from 'idb';
import { expect, it } from 'vitest';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { IndexedDBProfileRepository } from './repository';
import { decodeBackup, encodeBackup } from './backups';
import { WordMission } from '../learning/mission';
import { subjectSettings } from '../learning/subjects';
import { summarizePractice } from '../learning/review';

async function fixture() {
  const name = `spelling-save-${crypto.randomUUID()}`, repository = new IndexedDBProfileRepository(name), { profile, words } = await repository.load();
  const settings = subjectSettings(); settings.enabled.spelling = true;
  await repository.saveProfile({ ...profile, subjects: settings, missionComposition: [{ subject: 'spelling', questions: 1 }] });
  await repository.setCollectionCounts({ stars: 7 });
  const mission = new WordMission([words[0]], profile, repository, { async play() {}, cancel() {} }, [], 7, '2026-10-11', 42,
    undefined, undefined, { subjects: ['spelling'], settings, phonics: [], composition: [{ subject: 'spelling', questions: 1 }] });
  await mission.start(); for (let i = 0; i < 12; i++) await Promise.resolve();
  return { name, repository, mission, word: words[0], profile, cleanup: async () => { mission.dispose(); await repository.close(); await deleteDB(name); } };
}

it('persists complete spellings and rewards once, round-trips ZIP v4 and keeps recognition evidence unchanged', async () => {
  const f = await fixture();
  try {
    await f.mission.typeSpelling('q');
    for (const character of f.word.normalizedText) await f.mission.typeSpelling(character);
    await f.mission.end('finish_now'); const original = await f.repository.snapshot(), completed = original.events.find(event => event.outcome === 'assisted_correct')!;
    expect(original.events.map(event => event.subject)).toEqual(['spelling', 'spelling']);
    expect(completed).toMatchObject({ outcome: 'assisted_correct', spelling: { correctPrefix: f.word.normalizedText, mistakes: 1 } });
    await f.repository.savePractice(completed, true); expect((await f.repository.progress()).inventory.lifetimeStars).toBe(8);
    expect(original.grants).toHaveLength(1); expect(original.inventory.starAdjustment).toBe(7);
    expect(summarizePractice(original.events.filter(event => event.subject === 'words'), f.profile.timezone).eligibleFirstChoices).toBe(0);
    const blob = await encodeBackup(original), files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
    expect(JSON.parse(new TextDecoder().decode(files['manifest.json']))).toMatchObject({ version: 4, databaseVersion: 5 });
    const decoded = await decodeBackup(blob); expect(decoded.events).toEqual(original.events);
    await f.repository.replaceSnapshot(decoded); expect((await f.repository.snapshot()).events).toEqual(original.events);
    const sibling = await f.repository.createProfile('Sibling'); f.repository.activateProfile(sibling.id); await f.repository.replaceSnapshot(decoded);
    const clone = await f.repository.snapshot(), clonedCompletion = clone.events.find(event => event.outcome === 'assisted_correct')!;
    expect(clonedCompletion.contentId).not.toBe(completed.contentId);
    expect(clone.words.find(word => word.id === clonedCompletion.contentId)?.normalizedText).toBe(f.word.normalizedText);
    await expect(encodeBackup(clone)).resolves.toBeInstanceOf(Blob); expect(await f.repository.snapshot(f.profile.id)).toEqual(original);
    await f.repository.resetProfile({ learningHistory: true }); const reset = await f.repository.snapshot();
    expect(reset.events).toHaveLength(0); expect(reset.grants).toHaveLength(0); expect(reset.inventory).toMatchObject({ lifetimeStars: 8, starAdjustment: 8 });
    await expect(encodeBackup(reset)).resolves.toBeInstanceOf(Blob);
  } finally { await f.cleanup(); }
});

it('rejects incomplete spelling rewards, mismatched prefixes and independent success after errors', async () => {
  const f = await fixture();
  try {
    for (const character of f.word.normalizedText) await f.mission.typeSpelling(character); await f.mission.end('finish_now');
    const original = await f.repository.snapshot(), event = original.events[0];
    for (const patch of [{ correctPrefix: f.word.normalizedText.slice(0, -1) }, { correctPrefix: 'not-a-prefix' }, { mistakes: 1 }, { timeouts: 1 }]) {
      const changed = { ...original, events: [{ ...event, spelling: { ...event.spelling!, ...patch } }] };
      await expect(encodeBackup(changed)).rejects.toThrow();
    }
    await expect(encodeBackup({ ...original, events: [{ ...event, subject: 'words' }] })).rejects.toThrow('separate');
    expect(await f.repository.snapshot()).toEqual(original);
  } finally { await f.cleanup(); }
});

it('still accepts schema-5 ZIP v3 saves lacking spelling settings and history', async () => {
  const f = await fixture();
  try {
    await f.mission.end('finish_now'); await f.repository.resetProfile({ learningHistory: true });
    const original = await f.repository.snapshot(), settings = original.profile.subjects!;
    const { spelling: _enabled, ...enabled } = settings.enabled, { spelling: _weight, ...weights } = settings.weights;
    const legacy = { ...original, profile: { ...original.profile, subjects: { ...settings, enabled, weights }, missionComposition: [{ subject: 'words' as const, questions: 6 }] } };
    const files = unzipSync(new Uint8Array(await (await encodeBackup(legacy)).arrayBuffer()));
    const manifest = JSON.parse(new TextDecoder().decode(files['manifest.json'])); manifest.version = 3; files['manifest.json'] = strToU8(JSON.stringify(manifest));
    const decoded = await decodeBackup(new Blob([zipSync(files, { level: 0 })]));
    expect(subjectSettings(decoded.profile.subjects).enabled.spelling).toBe(false); expect(decoded.inventory.lifetimeStars).toBe(7);
  } finally { await f.cleanup(); }
});
