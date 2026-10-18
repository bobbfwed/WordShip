import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { deleteDoc, doc, getDocFromServer, serverTimestamp, setDoc, updateDoc, type Firestore } from 'firebase/firestore';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { FirebaseRemoteStore, ImmutableRecordCollisionError } from '../../src/sync/FirebaseRemoteStore';
import type { SyncRecord } from '../../src/sync/types';
import unlocks from '../../src/expansion/unlock-catalog.json';

const projectId = 'demo-wordship-local';
const owner = 'parent-owner-a';
const other = 'parent-owner-b';
let environment: RulesTestEnvironment;

function grantRecord(uid: string, id: string, overrides: Record<string, unknown> = {}) {
  return {
    schemaVersion: 1, ownerUid: uid, playerId: 'primary', deviceId: 'device-a', id,
    deviceSequence: 1, logicalTime: 1, clientCreatedAt: '2026-10-14T12:00:00.000Z', kind: 'rewardGrants',
    payload: { grant: { sessionId: 'session-1', promptId: 'prompt-1', stars: 1, createdAt: '2026-10-14T12:00:00.000Z' } },
    serverReceivedAt: serverTimestamp(), ...overrides,
  };
}

function familyRecord(uid: string, id: string, kind: string, payload: Record<string, unknown>, overrides: Record<string, unknown> = {}) {
  return { ...grantRecord(uid, id), kind, payload, ...overrides };
}
function wireComposition(composition: Array<{ subject: string; questions: number }>) {
  return { subjects: composition.map(block => block.subject), questions: composition.map(block => block.questions) };
}

beforeAll(async () => {
  environment = await initializeTestEnvironment({
    projectId,
    firestore: { rules: readFileSync(new URL('../../firebase/firestore.rules', import.meta.url), 'utf8') },
  });
});
beforeEach(async () => environment.clearFirestore());
afterAll(async () => { await environment.cleanup(); });

describe('Firestore immutable family record rules', () => {
  it('accepts safe-integer practice counters and rejects negative, fractional, or unsafe values', async () => {
    const db = environment.authenticatedContext(owner).firestore();
    const baseEvent = {
      eventId: 'event-1', deviceId: 'device-a', sessionId: 'session-1', promptId: 'prompt-1', contentId: 'content-1',
      subject: 'spelling', phase: 'answer', attemptIndex: 101, choice: null, firstChoice: false, priorHelp: false,
      replayCount: 101, inputMode: 'keyboard', outcome: 'timed_out', timestamp: '2026-10-18T12:00:00.000Z', activeMs: 0,
      spelling: { correctPrefix: '', mistakes: 1001, timeouts: 101, timeLimitMs: 15000 },
    };
    await assertSucceeds(setDoc(doc(db, 'families', owner, 'practiceEvents', 'practice-large'), familyRecord(owner, 'practice-large', 'practiceEvents', { event: baseEvent })));
    const maximum = {
      ...baseEvent, attemptIndex: Number.MAX_SAFE_INTEGER, replayCount: Number.MAX_SAFE_INTEGER,
      spelling: { ...baseEvent.spelling, mistakes: Number.MAX_SAFE_INTEGER, timeouts: Number.MAX_SAFE_INTEGER },
    };
    await assertSucceeds(setDoc(doc(db, 'families', owner, 'practiceEvents', 'practice-max-safe'), familyRecord(owner, 'practice-max-safe', 'practiceEvents', { event: maximum })));

    for (const field of ['attemptIndex', 'replayCount']) {
      for (const [label, value] of [['negative', -1], ['fractional', 1.5], ['unsafe', Number.MAX_SAFE_INTEGER + 1]] as const) {
        const id = `${field}-${label}`;
        await assertFails(setDoc(doc(db, 'families', owner, 'practiceEvents', id), familyRecord(owner, id, 'practiceEvents', {
          event: { ...baseEvent, [field]: value },
        })));
      }
    }
    for (const field of ['mistakes', 'timeouts']) {
      for (const [label, value] of [['negative', -1], ['fractional', 1.5], ['unsafe', Number.MAX_SAFE_INTEGER + 1]] as const) {
        const id = `spelling-${field}-${label}`;
        await assertFails(setDoc(doc(db, 'families', owner, 'practiceEvents', id), familyRecord(owner, id, 'practiceEvents', {
          event: { ...baseEvent, spelling: { ...baseEvent.spelling, [field]: value } },
        })));
      }
    }
  });

  it('accepts the optional screen-shake setting only as a boolean', async () => {
    const db = environment.authenticatedContext(owner).firestore();
    await assertSucceeds(setDoc(doc(db, 'families', owner, 'settingsOps', 'screen-shake'), familyRecord(owner, 'screen-shake', 'settingsOps', {
      field: 'screenShake', value: false,
    })));
    await assertFails(setDoc(doc(db, 'families', owner, 'settingsOps', 'screen-shake-invalid'), familyRecord(owner, 'screen-shake-invalid', 'settingsOps', {
      field: 'screenShake', value: 'yes',
    })));
  });

  it('denies unauthenticated access and keeps family records isolated by UID', async () => {
    const path = doc(environment.unauthenticatedContext().firestore(), 'families', owner, 'rewardGrants', 'grant-unauth');
    await assertFails(setDoc(path, grantRecord(owner, 'grant-unauth')));

    const ownerDoc = doc(environment.authenticatedContext(owner).firestore(), 'families', owner, 'rewardGrants', 'grant-a');
    await assertSucceeds(setDoc(ownerDoc, grantRecord(owner, 'grant-a')));
    const otherClient = environment.authenticatedContext(other).firestore();
    await assertFails(setDoc(doc(otherClient, 'families', owner, 'rewardGrants', 'grant-b'), grantRecord(owner, 'grant-b')));
    await assertFails(setDoc(doc(otherClient, 'families', owner, 'rewardGrants', 'grant-a'), grantRecord(owner, 'grant-a')));
  });

  it('accepts a valid immutable grant and rejects mutation or deletion', async () => {
    const compatDb = environment.authenticatedContext(owner).firestore();
    const db = (compatDb as unknown as { _delegate: Firestore })._delegate;
    const reference = doc(db, 'families', owner, 'rewardGrants', 'grant-valid');
    await assertSucceeds(setDoc(reference, grantRecord(owner, 'grant-valid')));
    await assertFails(updateDoc(reference, { 'payload.grant.stars': 0 }));
    await assertFails(deleteDoc(reference));
  });

  it('rejects malformed envelopes, invalid grant payloads, and mismatched owner fields', async () => {
    const db = environment.authenticatedContext(owner).firestore();
    const valid = grantRecord(owner, 'grant-malformed');
    await assertFails(setDoc(doc(db, 'families', owner, 'rewardGrants', 'grant-malformed'), { ...valid, schemaVersion: 2 }));
    await assertFails(setDoc(doc(db, 'families', owner, 'rewardGrants', 'grant-owner'), grantRecord(other, 'grant-owner')));
    await assertFails(setDoc(doc(db, 'families', owner, 'rewardGrants', 'grant-zero'), grantRecord(owner, 'grant-zero', {
      payload: { grant: { sessionId: 'session-1', promptId: 'prompt-1', stars: 0, createdAt: '2026-10-14T12:00:00.000Z' } },
    })));
    await assertFails(setDoc(doc(db, 'families', owner, 'unknownKind', 'doc'), grantRecord(owner, 'doc')));
    await assertFails(setDoc(doc(db, 'families', owner, 'rewardGrants', 'grant-child'), grantRecord(owner, 'grant-child', { playerId: 'child-2' })));
  });

  it('rejects oversized nested values, aggregate compositions, and device-only preferences', async () => {
    const db = environment.authenticatedContext(owner).firestore();
    await assertFails(setDoc(doc(db, 'families', owner, 'settingsOps', 'whole-subjects'), familyRecord(owner, 'whole-subjects', 'settingsOps', {
      field: 'subjects', value: { enabled: { words: true }, weights: { words: 1 }, oversized: 'x'.repeat(10000) },
    })));
    await assertFails(setDoc(doc(db, 'families', owner, 'settingsOps', 'whole-page-speech'), familyRecord(owner, 'whole-page-speech', 'settingsOps', {
      field: 'pageSpeech', value: { hangar: true, extra: 'x'.repeat(10000) },
    })));
    await assertFails(setDoc(doc(db, 'families', owner, 'settingsOps', 'voice-consent'), familyRecord(owner, 'voice-consent', 'settingsOps', {
      field: 'remoteVoiceConsent', value: true,
    })));
    await assertFails(setDoc(doc(db, 'families', owner, 'settingsOps', 'composition-total'), familyRecord(owner, 'composition-total', 'settingsOps', {
      field: 'missionComposition', value: wireComposition([{ subject: 'words', questions: 50 }, { subject: 'math', questions: 50 }, { subject: 'phonics', questions: 1 }]),
    })));
    await assertFails(setDoc(doc(db, 'families', owner, 'wordOps', 'word-tags'), familyRecord(owner, 'word-tags', 'wordOps', {
      action: 'create', wordKey: 'word|en-US|class', aliases: ['word-alias'],
      word: { normalizedText: 'class', displayText: 'class', introducedDate: '2026-10-14', createdAt: '2026-10-14T12:00:00.000Z',
        priority: 'normal', active: true, tags: ['t'.repeat(81)], audioStatus: 'needs_preview_or_approved_clip' },
    })));
    await assertFails(setDoc(doc(db, 'families', owner, 'wordOps', 'word-tags-count'), familyRecord(owner, 'word-tags-count', 'wordOps', {
      action: 'create', wordKey: 'word|en-US|class', aliases: ['word-alias'],
      word: { normalizedText: 'class', displayText: 'class', introducedDate: '2026-10-14', createdAt: '2026-10-14T12:00:00.000Z',
        priority: 'normal', active: true, tags: Array.from({ length: 31 }, () => 'ok'), audioStatus: 'needs_preview_or_approved_clip' },
    })));
    await assertFails(setDoc(doc(db, 'families', owner, 'wordOps', 'word-aliases'), familyRecord(owner, 'word-aliases', 'wordOps', {
      action: 'create', wordKey: 'word|en-US|class', aliases: ['a', 'b'],
      word: { normalizedText: 'class', displayText: 'class', introducedDate: '2026-10-14', createdAt: '2026-10-14T12:00:00.000Z',
        priority: 'normal', active: true, tags: [], audioStatus: 'needs_preview_or_approved_clip' },
    })));
    await assertFails(setDoc(doc(db, 'families', owner, 'inventoryOps', 'unknown-part'), familyRecord(owner, 'unknown-part', 'inventoryOps', {
      field: 'ownedParts', action: 'union', value: ['admin:all'],
    })));
    await assertFails(setDoc(doc(db, 'families', owner, 'wordOps', 'word-tags-nested'), familyRecord(owner, 'word-tags-nested', 'wordOps', {
      action: 'create', wordKey: 'word|en-US|class', aliases: ['word-alias'],
      word: { normalizedText: 'class', displayText: 'class', introducedDate: '2026-10-14', createdAt: '2026-10-14T12:00:00.000Z',
        priority: 'normal', active: true, tags: [null], audioStatus: 'needs_preview_or_approved_clip' },
    })));
    await assertFails(setDoc(doc(db, 'families', owner, 'phonicsOps', 'phonics-grapheme-nested'), familyRecord(owner, 'phonics-grapheme-nested', 'phonicsOps', {
      action: 'set', sound: { soundId: 'sound-a', parentLabel: 'Sound', allowedGraphemes: [{ nested: true }], enabled: true, audioRef: null, approved: false },
    })));
    await assertFails(setDoc(doc(db, 'families', owner, 'sessionEvents', 'session-play-id'), familyRecord(owner, 'session-play-id', 'sessionEvents', {
      session: { id: 'session-id', seed: 1, plannedSubjects: ['words'], activeDurationMs: 0, playSessionId: { nested: true },
        startedAt: '2026-10-14T12:00:00.000Z', endedAt: null, endReason: null, completedPromptCount: 0 },
    })));
    await assertFails(setDoc(doc(db, 'families', owner, 'sessionEvents', 'session-negative-seed'), familyRecord(owner, 'session-negative-seed', 'sessionEvents', {
      session: { id: 'session-seed', seed: -1, plannedSubjects: ['words'], activeDurationMs: 0,
        startedAt: '2026-10-14T12:00:00.000Z', endedAt: null, endReason: null, completedPromptCount: 0 },
    })));
    await assertFails(setDoc(doc(db, 'families', owner, 'playLogs', 'log-play-id'), familyRecord(owner, 'log-play-id', 'playLogs', {
      log: { id: 'log-id', playSessionId: { nested: true }, startedAt: '2026-10-14T12:00:00.000Z', updatedAt: '2026-10-14T12:00:00.000Z',
        endedAt: null, menuDurationMs: 0, missionDurationMs: 0, missionCount: 0 },
    })));
  });

  it('accepts maximum-length compositions with exact totals up to100', async () => {
    const db = environment.authenticatedContext(owner).firestore();
    const composition = Array.from({ length: 20 }, (_, index) => ({
      subject: ['words', 'phonics', 'math', 'spelling'][index % 4], questions: 5,
    }));
    await assertSucceeds(setDoc(doc(db, 'families', owner, 'settingsOps', 'composition-max'), familyRecord(owner, 'composition-max', 'settingsOps', {
      field: 'missionComposition', value: wireComposition(composition),
    })));
    const unevenComposition = Array.from({ length: 20 }, (_, index) => ({
      subject: ['words', 'phonics', 'math', 'spelling'][index % 4], questions: index === 0 ? 50 : index === 1 ? 32 : 1,
    }));
    await assertSucceeds(setDoc(doc(db, 'families', owner, 'settingsOps', 'composition-uneven'), familyRecord(owner, 'composition-uneven', 'settingsOps', {
      field: 'missionComposition', value: wireComposition(unevenComposition),
    })));
    await assertSucceeds(setDoc(doc(db, 'families', owner, 'sessionEvents', 'session-composition'), familyRecord(owner, 'session-composition', 'sessionEvents', {
      session: { id: 'session-1', seed: 42, plannedSubjects: ['words', 'phonics', 'math', 'spelling'], activeDurationMs: 3.5,
        plannedDurationMs: 10_000, plannedQuestionCount: 100, plannedComposition: wireComposition(unevenComposition),
        startedAt: '2026-10-14T12:00:00.000Z', endedAt: null, endReason: null, completedPromptCount: 0 },
    })));
  });

  it('accepts bounded maximum tag and phonics lists', async () => {
    const db = environment.authenticatedContext(owner).firestore();
    const tags = Array.from({ length: 30 }, (_, index) => index === 0 ? `\n${'t'.repeat(79)}` : 't'.repeat(80));
    await assertSucceeds(setDoc(doc(db, 'families', owner, 'wordOps', 'word-tags-max'), familyRecord(owner, 'word-tags-max', 'wordOps', {
      action: 'create', wordKey: 'word|en-US|class', aliases: ['word-alias'],
      word: { normalizedText: 'class', displayText: 'Class', introducedDate: '2026-10-14', createdAt: '2026-10-14T12:00:00.000Z',
        priority: 'normal', active: true, tags, audioStatus: 'needs_preview_or_approved_clip' },
    })));
    const allowedGraphemes = Array.from({ length: 20 }, () => 'g'.repeat(40));
    await assertSucceeds(setDoc(doc(db, 'families', owner, 'phonicsOps', 'phonics-graphemes-max'), familyRecord(owner, 'phonics-graphemes-max', 'phonicsOps', {
      action: 'set', sound: { soundId: 'sound-a', parentLabel: 'Sound', allowedGraphemes, enabled: true, audioRef: null, approved: false },
    })));
  });

  it('accepts registered expanded loadout slots and ownership lists above the old limit', async () => {
    const db = environment.authenticatedContext(owner).firestore();
    const values: Record<string, string> = { canopy: 'canopy.glass-drop', nozzle: 'nozzle.single-jet', paintAccent: 'palette.firecracker' };
    for (const [slot, value] of Object.entries(values)) {
      await assertSucceeds(setDoc(doc(db, 'families', owner, 'loadoutOps', `expanded-${slot}`),
        familyRecord(owner, `expanded-${slot}`, 'loadoutOps', { slot, value })));
    }
    const slots: Record<string, string> = { hull: 'hull', wing: 'wings', canopy: 'canopy', nozzle: 'nozzle', palette: 'paint', trail: 'trail' };
    const byId = new Map(unlocks.entities.map(item => [item.id, item]));
    const parts = unlocks.unlockOrder.cosmetic.map(({ id }) => `${slots[byId.get(id)!.category]}:${id}`);
    parts.push('hull:titan', 'hull:hull.titan', 'decal:star', 'decal:decal.star', 'trail:gold', 'trail:trail.solar-flare');
    expect(parts).toHaveLength(104);
    await assertSucceeds(setDoc(doc(db, 'families', owner, 'inventoryOps', 'expanded-cosmetics'),
      familyRecord(owner, 'expanded-cosmetics', 'inventoryOps', { field: 'ownedCosmetics', action: 'union', value: parts })));
    const gameplaySlots: Record<string, string> = { weapon: 'weapon', pulse: 'power', map: 'map' };
    const gameplay = unlocks.unlockOrder.gameplay.map(({ id }) => `${gameplaySlots[byId.get(id)!.category]}:${id}`);
    expect(gameplay).toHaveLength(45);
    // The 256-element wire bound is intentionally tested at capacity. Duplicate known IDs
    // keep this boundary independent of the catalog size while every registered ID is present.
    const maxInventory = [...gameplay, ...Array.from({ length: 256 - gameplay.length }, (_, index) => gameplay[index % gameplay.length])];
    await assertSucceeds(setDoc(doc(db, 'families', owner, 'inventoryOps', 'expanded-gameplay-max-boundary'),
      familyRecord(owner, 'expanded-gameplay-max-boundary', 'inventoryOps', { field: 'ownedParts', action: 'union', value: maxInventory })));
  });

  it('rejects malformed wire compositions', async () => {
    const db = environment.authenticatedContext(owner).firestore();
    const cases: Array<[string, unknown]> = [
      ['extra', { subjects: ['words'], questions: [1], extra: true }],
      ['mismatch', { subjects: ['words', 'math'], questions: [1] }],
      ['fraction', { subjects: ['words'], questions: [1.5] }],
      ['unknown', { subjects: ['unknown'], questions: [1] }],
      ['total', wireComposition([{ subject: 'words', questions: 50 }, { subject: 'math', questions: 50 }, { subject: 'phonics', questions: 1 }])],
    ];
    for (const [id, value] of cases) await assertFails(setDoc(doc(db, 'families', owner, 'settingsOps', `composition-${id}`), familyRecord(owner, `composition-${id}`, 'settingsOps', {
      field: 'missionComposition', value,
    })));
  });

  it('uploads create-only records, verifies duplicate payloads from the server, detects collisions, and scans in server order', async () => {
    const compatDb = environment.authenticatedContext(owner).firestore();
    const db = (compatDb as unknown as { _delegate: Firestore })._delegate;
    const remote = new FirebaseRemoteStore(db);
    const first: SyncRecord = {
      schemaVersion: 1, ownerUid: owner, playerId: 'primary', deviceId: 'device-a', id: 'grant-remote',
      deviceSequence: 2, logicalTime: 2, clientCreatedAt: '2026-10-14T12:01:00.000Z', kind: 'rewardGrants',
      payload: { grant: { sessionId: 'session-1', promptId: 'prompt-2', stars: 1, createdAt: '2026-10-14T12:01:00.000Z' } },
    };
    const signal = new AbortController().signal;
    await remote.upload(first, signal);
    await remote.upload(first, signal); // Matching server record is safely acknowledged.
    await expect(remote.upload({ ...first, payload: { grant: { ...first.payload.grant as object, createdAt: '2026-10-14T12:02:00.000Z' } } }, signal))
      .rejects.toBeInstanceOf(ImmutableRecordCollisionError);

    const pages: SyncRecord[][] = [];
    await remote.scan(owner, signal, async page => { pages.push(page); });
    expect(pages.flat().map(item => item.id)).toEqual(['grant-remote']);
  });

  it('encodes mission compositions only on the Firestore wire and restores them before comparison and scan', async () => {
    const compatDb = environment.authenticatedContext(owner).firestore();
    const db = (compatDb as unknown as { _delegate: Firestore })._delegate;
    const remote = new FirebaseRemoteStore(db);
    const localComposition = [{ subject: 'words' as const, questions: 50 }, { subject: 'math' as const, questions: 32 },
      ...Array.from({ length: 18 }, (_, index) => ({ subject: ['phonics', 'spelling'][index % 2] as 'phonics' | 'spelling', questions: 1 }))];
    const record: SyncRecord = {
      schemaVersion: 1, ownerUid: owner, playerId: 'primary', deviceId: 'device-a', id: 'mission-wire',
      deviceSequence: 1, logicalTime: 1, clientCreatedAt: '2026-10-14T12:00:00.000Z', kind: 'settingsOps',
      payload: { field: 'missionComposition', value: localComposition },
    };
    const sessionRecord: SyncRecord = {
      schemaVersion: 1, ownerUid: owner, playerId: 'primary', deviceId: 'device-a', id: 'mission-session-wire',
      deviceSequence: 2, logicalTime: 2, clientCreatedAt: '2026-10-14T12:00:00.000Z', kind: 'sessionEvents',
      payload: { session: { id: 'session-wire', seed: 42, plannedSubjects: ['words', 'math', 'phonics', 'spelling'], activeDurationMs: 2.5,
        plannedDurationMs: 10_000, plannedQuestionCount: 100, plannedComposition: localComposition,
        startedAt: '2026-10-14T12:00:00.000Z', endedAt: null, endReason: null, completedPromptCount: 0 } },
    };
    const signal = new AbortController().signal;
    await remote.upload(record, signal);
    await remote.upload(record, signal);
    await remote.upload(sessionRecord, signal);
    await remote.upload(sessionRecord, signal);
    const stored = await getDocFromServer(doc(db, 'families', owner, 'settingsOps', record.id));
    expect(stored.data()?.payload.value).toEqual(wireComposition(localComposition));
    const storedSession = await getDocFromServer(doc(db, 'families', owner, 'sessionEvents', sessionRecord.id));
    expect(storedSession.data()?.payload.session.plannedComposition).toEqual(wireComposition(localComposition));
    const pages: SyncRecord[][] = [];
    await remote.scan(owner, signal, async page => { pages.push(page); });
    expect(pages.flat().find(item => item.id === record.id)?.payload).toEqual(record.payload);
    expect(pages.flat().find(item => item.id === sessionRecord.id)?.payload).toEqual(sessionRecord.payload);
  });
});
