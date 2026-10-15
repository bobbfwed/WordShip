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
