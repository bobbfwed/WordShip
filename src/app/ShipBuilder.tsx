import { useEffect, useRef, useState } from 'react';
import { equipment, isPartUnlocked, mapName, nextCosmetic, nextReward, shipArt, shipName, type Loadout, type LoadoutSlot } from '../learning/progression';

const labels: Record<LoadoutSlot, string> = { hull: 'Hull', wings: 'Wings', trail: 'Engine trail', paint: 'Paint', weapon: 'Weapon pattern', decal: 'Cockpit decal', map: 'Adventure map', power: 'Burst ability' };
const icons: Record<LoadoutSlot, string> = { hull: '◈', wings: '⌁', trail: '✦', paint: '◉', weapon: '↟', decal: '✧', map: '◎', power: '✺' };
const description: Partial<Record<LoadoutSlot, string>> = { weapon: 'Fires only after an answer is collected.', power: 'Used in the safe post-answer battle.' };

export function ProgressRail({ stars, ownedParts = [], salvage = 0, ownedCosmetics = [] }: { stars: number; ownedParts?: string[]; salvage?: number; ownedCosmetics?: string[] }) {
  const reward = nextReward(stars, ownedParts), cosmetic = nextCosmetic(salvage, ownedCosmetics);
  return <section className="progress-rails" aria-label="Hangar unlock progress">
    <ProgressTrack title="NEXT ADVENTURE UPGRADE" value={stars} currency="Adventure Stars" reward={reward?.name ?? 'Every adventure upgrade unlocked!'} threshold={reward?.stars} image="" mapId={reward?.parts[0]?.split(':')[1]} />
    <ProgressTrack title="NEXT SHIP COSMETIC" value={salvage} currency="Salvage" reward={cosmetic?.name ?? 'Every cosmetic unlocked!'} threshold={cosmetic?.salvage} image={shipArt({ hull: cosmetic?.slot === 'hull' && cosmetic.id === 'comet' ? 'comet' : 'scout', wings: 'classic', paint: 'silver', trail: 'mint', weapon: 'pulse', decal: 'none', map: 'starfield', power: 'nova' })} />
  </section>;
}

function ProgressTrack({ title, value, currency, reward, threshold, image, mapId }: { title: string; value: number; currency: string; reward: string; threshold?: number; image: string; mapId?: string }) {
  return <div className="progress-rail">
    {mapId ? <div className={`progress-art map-art map-${mapId}`} aria-hidden="true"><span>✦</span></div> : <img className="progress-art" src={image} alt="" aria-hidden="true" />}
    <div><span className="eyebrow">{title}</span><strong>{reward}</strong>
      {threshold !== undefined ? <><progress aria-label={`Progress toward ${reward}`} value={Math.min(value, threshold)} max={threshold} /><span>{value} / {threshold} {currency} · {Math.max(0, threshold - value)} to go</span></> : <span>{value} {currency} collected · your collection is ready</span>}
    </div>
  </div>;
}

export function ShipBuilder({ loadout, stars, ownedParts, salvage = 0, ownedCosmetics = [], ready, reduced, onEquip }: {
  loadout: Loadout; stars: number; ownedParts: string[]; salvage?: number; ownedCosmetics?: string[]; ready: boolean; reduced: boolean;
  onEquip: (loadout: Loadout) => Promise<void>;
}) {
  const [draft, setDraft] = useState(loadout), [saving, setSaving] = useState(false), [error, setError] = useState('');
  const queue = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => { setDraft(loadout); }, [loadout]);

  function select(slot: LoadoutSlot, id: string) {
    if (!ready || saving) return;
    const item = equipment[slot].find(option => option.id === id);
    if (!item || !isPartUnlocked(slot, id, stars, ownedParts, salvage, ownedCosmetics)) return;
    const next = { ...draft, [slot]: id } as Loadout;
    setDraft(next); setError(''); setSaving(true);
    queue.current = queue.current.catch(() => {}).then(async () => {
      try { await onEquip(next); setError(''); }
      catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not save this choice. Retry when ready.'); }
    }).finally(() => setSaving(false));
  }

  async function retry() {
    setSaving(true);
    queue.current = queue.current.catch(() => {}).then(async () => {
      try { await onEquip(draft); setError(''); }
      catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not save this ship. Try again.'); }
    }).finally(() => setSaving(false));
  }

  return <section className="ship-builder" aria-labelledby="builder-heading">
    <details open><summary><h2 id="builder-heading">Build your ship</h2><span>Choose a part to equip it right away</span></summary>
      <div className={`builder-preview ${draft.trail === 'gold' ? 'gold-engine' : draft.trail === 'flare' ? 'flare-engine' : ''} ${reduced ? 'reduced-preview' : ''}`} data-testid="builder-preview" data-loadout={JSON.stringify(draft)}>
        <span className={`power-preview power-${draft.power ?? 'nova'}`} aria-hidden="true" />
        <span className={`weapon-preview always-firing ${draft.weapon}`} aria-hidden="true" />
        <img src={shipArt(draft)} alt={`${shipName(draft)} with ${draft.wings} wings, ${draft.paint} paint and ${draft.decal} decal`} />
        <span className="scout-engine" aria-hidden="true" />
      </div>
      <p className="builder-caption">{shipName(draft)} · {mapName(draft)} · {equipment.weapon.find(item => item.id === draft.weapon)?.name}</p>
      <p className="feedback" role="status">{saving ? 'Saving your ship…' : error || 'Engine, weapon and burst ability previews stay active while you build.'}</p>
      {error && <button className="button secondary retry-save" disabled={!ready || saving} onClick={() => void retry()}>Retry save</button>}
      <div className="builder-options">{(Object.keys(equipment) as LoadoutSlot[]).map(slot =>
        <section className="builder-category" key={slot} aria-label={labels[slot]}>
          <h3><span aria-hidden="true">{icons[slot]}</span> {labels[slot]}</h3>
          {description[slot] && <p>{description[slot]}</p>}
          <div className="part-grid">{equipment[slot].map(item => {
            const locked = !isPartUnlocked(slot, item.id, stars, ownedParts, salvage, ownedCosmetics), selected = draft[slot] === item.id;
            return <button key={item.id} className={`part-card ${selected ? 'selected' : ''} ${locked ? 'locked' : ''}`} aria-pressed={selected} aria-disabled={locked || !ready} disabled={locked || !ready || saving}
              onClick={() => select(slot, item.id)}>
              <span className="part-icon" aria-hidden="true">{locked ? '🔒' : icons[slot]}</span>
              <strong>{item.name}</strong>
              <small>{locked ? isCosmetic(slot) ? `Unlock at ${item.salvage} Salvage · ${Math.max(0, item.salvage - salvage)} to go` : `Unlock at ${item.stars} Adventure Stars · ${Math.max(0, item.stars - stars)} to go` : selected ? 'Equipped' : 'Available'}</small>
            </button>;
          })}</div>
        </section>)}</div>
      <p className="fine-print">Full Power activates after an answer: Nova clears drones; Shield absorbs combat hits; Slow calms world movement; Magnet pulls decorative scrap. Weapons and Magnet never affect answer pods.</p>
    </details>
  </section>;
}

function isCosmetic(slot: LoadoutSlot): boolean { return ['hull', 'wings', 'trail', 'paint', 'decal'].includes(slot); }
