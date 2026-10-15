# Expanded unlock catalog and save migration

The ship catalog follows `wordship-unlock-pack/unlock_catalog.json`. Its nine starter IDs and the exact ordered lists of 45 gameplay unlocks and 98 cosmetic unlocks are loaded by `src/expansion/catalog.ts`; category grouping never determines queue order.

Inventory progression is version 5. The migration keeps every prior ownership entry, adds canonical catalog aliases where an old short ID has a matching item, and retains the old short entries for save and cloud compatibility. Titan, the legacy star decal, Shield, Slow, Magnet, and prior Comet/paint/trail selections remain available. A count adjustment keeps existing ownership. Collection reset behavior remains scoped to the selected reward track.

Palettes have shared inventory ownership for primary and accent use. The equipped `paint` and `paintAccent` fields remain independent, including their sync operations. Lowering Salvage preserves both channels' access to an earned palette, and legacy palette aliases work in either channel. Original immutable cloud records are preserved.

The existing seven Adventure Star thresholds remain 5, 15, 25, 40, 60, 80, and 110. The existing seven Salvage thresholds are sorted to 4, 6, 8, 12, 15, 24, and 30. After those entries, each queue uses the parent-approved ordinal configuration in `default-config.json`: the next requirement is the prior threshold plus a configurable base gap; the gap increases by the configured increment every configured number of later unlocks. Each later requirement is cumulative and strictly increasing. Invalid or absent tuning returns `Infinity` internally and is marked unavailable, so no catalog item becomes free by falling back to zero.

With the current initial tuning, all 45 gameplay and 98 cosmetic unlocks have finite requirements. Costs are a pacing hypothesis, not a measured result. The migration does not rewrite Adventure Star or Salvage ledgers, and old ZIP versions remain accepted because the save envelope is unchanged. Backups and Firestore now validate registered canonical IDs plus retained legacy aliases, all new loadout slots, and ownership arrays up to 256 entries.
