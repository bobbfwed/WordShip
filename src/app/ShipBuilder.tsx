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

export function ShipBuilder({ loadout, stars, ownedParts, salvage = 0, ownedCosmetics = [], ready, reduced, onEquip, onBack }: {
  loadout: Loadout; stars: number; ownedParts: string[]; salvage?: number; ownedCosmetics?: string[]; ready: boolean; reduced: boolean;
  onEquip: (loadout: Loadout) => Promise<void>;
  onBack: () => void;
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

  const slots = Object.keys(equipment) as LoadoutSlot[], leftSlots = slots.slice(0, 4), rightSlots = slots.slice(4);
  const categories = (group: LoadoutSlot[]) => group.map(slot => <section className="builder-category" key={slot} aria-label={labels[slot]}>
    <h2><span aria-hidden="true">{icons[slot]}</span> {labels[slot]}</h2>
    {description[slot] && <p>{description[slot]}</p>}
    <div className="part-grid">{equipment[slot].map(item => {
      const locked = !isPartUnlocked(slot, item.id, stars, ownedParts, salvage, ownedCosmetics), selected = draft[slot] === item.id;
      const previewLoadout = { ...draft, [slot]: item.id } as Loadout;
      return <button key={item.id} className={`part-card ${selected ? 'selected' : ''} ${locked ? 'locked' : ''}`} aria-pressed={selected}
        aria-label={`${item.name}, ${locked ? isCosmetic(slot) ? `locked, ${item.salvage - salvage} Salvage remaining` : `locked, ${item.stars - stars} Adventure Stars remaining` : selected ? 'equipped' : 'available'}`}
        disabled={locked || !ready || saving} onClick={() => select(slot, item.id)}>
        <PartPreview slot={slot} id={item.id} loadout={previewLoadout} />
        <strong>{item.name}</strong>
        <small>{locked ? isCosmetic(slot) ? `Unlock at ${item.salvage} Salvage · ${Math.max(0, item.salvage - salvage)} to go` : `Unlock at ${item.stars} Adventure Stars · ${Math.max(0, item.stars - stars)} to go` : selected ? 'Equipped' : 'Available'}</small>
      </button>;
    })}</div>
  </section>);

  return <main className="builder-page">
    <header className="builder-page-header"><div><p className="eyebrow">SHIPYARD / PROFILE COLLECTION</p><h1 id="builder-heading">Build your ship</h1><p>Choose a part to equip it right away. Locked upgrades show what you need to collect.</p></div><button className="button secondary" onClick={onBack}>Back to hangar</button></header>
    <p className="feedback builder-save-status" role="status">{saving ? 'Saving your ship…' : error || `${stars} Adventure Stars · ${salvage} Salvage`}</p>
    {error && <button className="button secondary retry-save" disabled={!ready || saving} onClick={() => void retry()}>Retry save</button>}
    <div className="builder-orbit-layout">
      <div className="builder-side builder-side-left">{categories(leftSlots)}</div>
      <section className={`builder-center ${reduced ? 'reduced-preview' : ''}`} aria-label="Current ship preview">
        <span className={`builder-aura power-${draft.power ?? 'nova'}`} aria-hidden="true" />
        <span className={`weapon-preview builder-weapon ${draft.weapon}`} aria-hidden="true" />
        <span className={`trail-preview trail-${draft.trail}`} aria-hidden="true" />
        <img src={shipArt(draft)} alt={`Your ${shipName(draft)} ship, with ${draft.wings} wings, ${draft.paint} paint, ${draft.weapon} weapon and ${draft.decal} decal`} data-testid="builder-preview" data-loadout={JSON.stringify(draft)} />
        <div className="builder-caption"><strong>{shipName(draft)}</strong><span>{mapName(draft)} · {equipment.weapon.find(item => item.id === draft.weapon)?.name} · {equipment.power.find(item => item.id === draft.power)?.name}</span></div>
      </section>
      <div className="builder-side builder-side-right">{categories(rightSlots)}</div>
    </div>
    <p className="fine-print">Adventure upgrades change maps, weapons or burst abilities. Salvage unlocks visual ship cosmetics. Weapons and Magnet never affect answer pods.</p>
  </main>;
}

function isCosmetic(slot: LoadoutSlot): boolean { return ['hull', 'wings', 'trail', 'paint', 'decal'].includes(slot); }

function PartPreview({ slot, id, loadout }: { slot: LoadoutSlot; id: string; loadout: Loadout }) {
  if (slot === 'map') return <span className={`part-preview part-map map-${id}`} aria-hidden="true"><span>✦</span></span>;
  if (slot === 'power') return <span className={`part-preview part-power power-${id}`} aria-hidden="true">{id === 'shield' ? '⬡' : id === 'slow' ? '◉' : id === 'magnet' ? '⊛' : '✦'}</span>;
  return <span className={`part-preview part-ship part-${slot} ${slot === 'trail' ? `preview-trail-${id}` : ''}`} aria-hidden="true">
    <img src={shipArt(loadout)} alt="" />{slot === 'trail' && <i />}
  </span>;
}
