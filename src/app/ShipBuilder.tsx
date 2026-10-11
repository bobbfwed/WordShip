import { useEffect, useState } from 'react';
import { equipment, mapName, nextReward, shipArt, shipName, type Loadout, type LoadoutSlot } from '../learning/progression';

export function ProgressRail({ stars }: { stars: number }) {
  const next = nextReward(stars);
  return <section className="progress-rail" aria-label="Next ship reward">
    <span className="reward-icon" aria-hidden="true">{next?.icon ?? '✦'}</span>
    <div><strong>{next ? `Next: ${next.name}` : 'Your collection is complete!'}</strong>
      {next ? <><progress aria-label={`Progress toward ${next.name}`} value={stars} max={next.stars} />
        <span>{stars} / {next.stars} Build Stars · {next.stars - stars} to go</span></>
        : <span>{stars} lifetime Build Stars. Every part stays yours.</span>}
    </div>
  </section>;
}

export function ShipBuilder({ loadout, stars, ready, reduced, onEquip }: {
  loadout: Loadout; stars: number; ready: boolean; reduced: boolean;
  onEquip: (loadout: Loadout) => Promise<void>;
}) {
  const [draft, setDraft] = useState(loadout), [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('Try your parts here. Equip when you like your ship.');
  const [previewing, setPreviewing] = useState(false);
  useEffect(() => { setDraft(loadout); }, [loadout]);
  useEffect(() => {
    if (!previewing) return;
    const timer = setTimeout(() => setPreviewing(false), 1800);
    return () => clearTimeout(timer);
  }, [previewing]);
  const changed = (Object.keys(equipment) as LoadoutSlot[]).some(slot => draft[slot] !== loadout[slot]);
  async function equip() {
    setSaving(true);
    try { await onEquip(draft); setMessage('Ship equipped and saved. Your stars stay yours.'); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Could not save your ship. Try Equip ship again.'); }
    finally { setSaving(false); }
  }
  return <section className="ship-builder" aria-labelledby="builder-heading">
    <details><summary><h2 id="builder-heading">Build your ship</h2><span>Try your earned parts</span></summary>
    <div className={`builder-preview ${draft.trail === 'gold' ? 'gold-engine' : draft.trail === 'flare' ? 'flare-engine' : ''} ${previewing && !reduced ? 'preview-firing' : ''}`}
      data-testid="builder-preview" data-loadout={JSON.stringify(draft)}>
      <img src={shipArt(draft)} alt={`${shipName(draft)} with ${draft.wings} wings, ${draft.paint} paint and ${draft.decal} decal`} />
      <span className="scout-engine" aria-hidden="true" />
      {previewing && <span className={`weapon-preview ${draft.weapon}`} aria-hidden="true" />}
    </div>
    <p className="builder-caption">{shipName(draft)} · {mapName(draft)} · {equipment.weapon.find(item => item.id === draft.weapon)?.name}</p>
    <div className="builder-fields">{(Object.keys(equipment) as LoadoutSlot[]).map(slot =>
      <div key={slot}><label htmlFor={`ship-${slot}`}>{({ hull: 'Hull', wings: 'Wings', trail: 'Engine trail', paint: 'Paint', weapon: 'Weapon', decal: 'Cockpit decal', map: 'Adventure map', power: 'Burst ability' })[slot]}</label>
        <select id={`ship-${slot}`} value={draft[slot]} disabled={!ready || saving} onChange={event => { setDraft({ ...draft, [slot]: event.target.value }); setMessage('Previewing your choices. Equip ship to save.'); }}>
          {equipment[slot].map(item => <option key={item.id} value={item.id} disabled={item.stars > stars}>
            {item.name}{item.stars > stars ? ` · unlock at ${item.stars} stars` : ''}</option>)}
        </select>
      </div>)}</div>
    <div className="button-row"><button className="button secondary" disabled={!ready || previewing} onClick={() => setPreviewing(true)}>Preview engine + weapon</button>
      <button className="button primary" disabled={!ready || saving || !changed} onClick={() => void equip()}>{saving ? 'Saving ship…' : 'Equip ship'}</button></div>
    <p className="feedback" role="status">{message}</p>
    <p className="fine-print">Full Power activates your ability after collecting an answer: Nova clears drones; Shield absorbs combat hits; Slow calms world movement; Magnet pulls decorative scrap. Answer pods are always unaffected by weapons and Magnet.</p>
    </details>
  </section>;
}
