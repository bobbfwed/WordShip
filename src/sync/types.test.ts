import { describe, expect, it } from 'vitest';
import { validateSyncPayload, type SyncKind } from './types';
import { catalogSlotForItem, cosmeticUnlockIds } from '../expansion/catalog';

const valid = (kind: SyncKind, payload: Record<string, unknown>) => validateSyncPayload(kind, payload);

describe('expanded ship IDs on the sync wire', () => {
  it('accepts canonical new slots and keeps legacy short values readable', () => {
    expect(() => valid('loadoutOps', { slot: 'wings', value: 'wing.stub-fins' })).not.toThrow();
    expect(() => valid('loadoutOps', { slot: 'canopy', value: 'canopy.glass-drop' })).not.toThrow();
    expect(() => valid('loadoutOps', { slot: 'nozzle', value: 'nozzle.single-jet' })).not.toThrow();
    expect(() => valid('loadoutOps', { slot: 'paintAccent', value: 'palette.firecracker' })).not.toThrow();
    expect(() => valid('loadoutOps', { slot: 'power', value: 'nova' })).not.toThrow();
    expect(() => valid('loadoutOps', { slot: 'hull', value: 'titan' })).not.toThrow();
    expect(() => valid('loadoutOps', { slot: 'weapon', value: 'map.ice-ring' })).toThrow('Invalid loadoutOps payload');
  });

  it('accepts registered expanded ownership above the former 64-item limit and rejects unknown IDs', () => {
    const parts = cosmeticUnlockIds.slice(0, 70).map(id => `${catalogSlotForItem(id)}:${id}`);
    expect(parts).toHaveLength(70);
    expect(() => valid('inventoryOps', { field: 'ownedCosmetics', action: 'union', value: parts })).not.toThrow();
    expect(() => valid('inventoryOps', { field: 'ownedParts', action: 'union', value: ['paint:palette.made-up'] })).toThrow('Invalid inventoryOps payload');
  });
});

describe('practice counter sync bounds', () => {
  const event = (overrides: Record<string, unknown> = {}) => ({
    eventId: 'event-1', deviceId: 'device-1', sessionId: 'session-1', promptId: 'prompt-1', contentId: 'content-1',
    subject: 'spelling', phase: 'answer', attemptIndex: 101, choice: null, firstChoice: false, priorHelp: false,
    replayCount: 101, inputMode: 'keyboard', outcome: 'timed_out', timestamp: '2026-10-18T12:00:00.000Z', activeMs: 0,
    spelling: { correctPrefix: '', mistakes: 1001, timeouts: 101, timeLimitMs: 15000 },
    ...overrides,
  });
  const validate = (value: Record<string, unknown>) => valid('practiceEvents', { event: value });

  it('accepts values above former caps through the safe-integer boundary', () => {
    expect(() => validate(event())).not.toThrow();
    expect(() => validate(event({
      attemptIndex: Number.MAX_SAFE_INTEGER, replayCount: Number.MAX_SAFE_INTEGER,
      spelling: { correctPrefix: '', mistakes: Number.MAX_SAFE_INTEGER, timeouts: Number.MAX_SAFE_INTEGER, timeLimitMs: 15000 },
    }))).not.toThrow();
  });

  it('rejects negative, fractional, and unsafe practice counters', () => {
    for (const field of ['attemptIndex', 'replayCount']) {
      for (const value of [-1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
        expect(() => validate(event({ [field]: value }))).toThrow('Invalid practiceEvents payload');
      }
    }
    for (const field of ['mistakes', 'timeouts']) {
      for (const value of [-1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
        expect(() => validate(event({ spelling: { correctPrefix: '', mistakes: 0, timeouts: 0, timeLimitMs: 15000, [field]: value } })))
          .toThrow('Invalid practiceEvents payload');
      }
    }
  });
});
