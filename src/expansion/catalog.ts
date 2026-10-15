import source from './unlock-catalog.json';

export type CatalogTrack = 'gameplay' | 'cosmetic';
export type CatalogCategory = 'hull' | 'wing' | 'canopy' | 'nozzle' | 'palette' | 'trail' | 'weapon' | 'pulse' | 'map';
export type CatalogEntity = {
  id: string;
  category: CatalogCategory;
  track: CatalogTrack;
  name: string;
  detail: string;
  isStarter: boolean;
  asset: string;
};
export const unlockCatalog = source as { schemaVersion: number; starterItemIds: string[]; entities: CatalogEntity[];
  unlockOrder: { gameplay: { order: number; id: string; tier: string }[]; cosmetic: { order: number; id: string; tier: string }[] } };
export const catalogEntities = unlockCatalog.entities;
export const starterItemIds = [...unlockCatalog.starterItemIds];
export const gameplayUnlockIds = unlockCatalog.unlockOrder.gameplay.map(item => item.id);
export const cosmeticUnlockIds = unlockCatalog.unlockOrder.cosmetic.map(item => item.id);
export const catalogById = new Map(catalogEntities.map(item => [item.id, item]));

export const catalogSlotForItem = (id: string) => {
  const item = catalogById.get(id);
  if (!item) return undefined;
  return ({ hull: 'hull', wing: 'wings', canopy: 'canopy', nozzle: 'nozzle', palette: 'paint', trail: 'trail', weapon: 'weapon', pulse: 'power', map: 'map' } as const)[item.category];
};
export const catalogSlotNames = {
  hull: 'Hull', wing: 'Wings', canopy: 'Canopy', nozzle: 'Nozzle', palette: 'Palette', trail: 'Trail', weapon: 'Weapon', pulse: 'Pulse', map: 'Map',
} as const;

export function isCatalogItemId(id: string): boolean { return catalogById.has(id); }
