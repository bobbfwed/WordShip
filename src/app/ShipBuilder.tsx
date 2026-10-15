import { useEffect, useMemo, useRef, useState } from 'react';
import { equipment, equipmentSlotOrder, isPartUnlocked, isCosmeticSlot, mapName, requirementForOrdinal, shipName, catalogSlotForItem, catalogSlotNames, type Loadout, type LoadoutSlot } from '../learning/progression';
import { catalogById, catalogEntities, cosmeticUnlockIds, gameplayUnlockIds, type CatalogTrack, type CatalogCategory } from '../expansion/catalog';
import { PartPreview, TrailPreview } from './PartPreview';
import { ModularShip, MapPreview } from '../expansion/ModularShip';
import { AudioPreview } from '../audio/preview';
import '../expansion/expansion-builder.css';

const icons: Partial<Record<LoadoutSlot, string>> = { hull: '◈', wings: '⌁', trail: '✦', paint: '◉', paintAccent: '✧', weapon: '↟', decal: '✳', map: '◌', power: '✺', canopy: '◇', nozzle: '⌁' };
const descriptions: Partial<Record<LoadoutSlot, string>> = {
  weapon: 'Fires during the short battle after an answer is collected.', power: 'A special effect for post-answer battles.', map: 'Changes the battle scenery. It does not change learning choices.',
  trail: 'Visual only. Engine trails do not affect movement or answers.', paint: 'Pick a primary ship color. Mix it with any owned accent.', paintAccent: 'Pick an accent independently from your primary color.',
  hull: 'Cosmetic silhouette; ship hitbox and movement stay the same.', wings: 'Cosmetic silhouette; ship hitbox and movement stay the same.',
};
const slots = equipmentSlotOrder.filter(slot => equipment[slot]?.length) as LoadoutSlot[];
const slotTitle = (slot: LoadoutSlot) => { if (slot === 'decal') return 'Cockpit decal'; if (slot === 'paint') return 'Primary palette'; if (slot === 'paintAccent') return 'Accent palette'; const category: CatalogCategory = slot === 'wings' ? 'wing' : slot === 'power' ? 'pulse' : slot; return catalogSlotNames[category]; };
const requirements = (track: CatalogTrack) => (track === 'gameplay' ? gameplayUnlockIds : cosmeticUnlockIds)
  .map(id => catalogById.get(id)).filter((item): item is NonNullable<typeof item> => Boolean(item));

export function ProgressRail({ stars, ownedParts = [], salvage = 0, ownedCosmetics = [], loadout = defaultLoadout, reduced = false }: { stars: number; ownedParts?: string[]; salvage?: number; ownedCosmetics?: string[]; loadout?: Loadout; reduced?: boolean }) {
  return <section className="progress-rails" aria-label="Hangar unlock progress">
    <ProgressTrack title="NEXT ADVENTURE UPGRADE" balance={stars} currency="Adventure Stars" track="gameplay" owned={ownedParts} loadout={loadout} reduced={reduced} />
    <ProgressTrack title="NEXT SHIP COSMETIC" balance={salvage} currency="Salvage" track="cosmetic" owned={ownedCosmetics} loadout={loadout} reduced={reduced} />
  </section>;
}

function ProgressTrack({ title, balance, currency, track, owned, loadout, reduced }: { title: string; balance: number; currency: string; track: CatalogTrack; owned: string[]; loadout: Loadout; reduced: boolean }) {
  const items = requirements(track), unlocked = (item: (typeof items)[number]) => {
    const slot = catalogSlotForItem(item.id); return Boolean(slot && isPartUnlocked(slot, item.id, track === 'gameplay' ? balance : 0, track === 'gameplay' ? owned : [], track === 'cosmetic' ? balance : 0, track === 'cosmetic' ? owned : []));
  }, firstUnowned = items.findIndex(item => {
    return !unlocked(item);
  });
  const selectedIndex = firstUnowned < 0 ? items.length : firstUnowned;
  const current = items[selectedIndex], ordinal = selectedIndex + 1;
  const requirement = current ? requirementForOrdinal(track, ordinal) : undefined;
  const slot = current ? catalogSlotForItem(current.id) : undefined;
  const configured = requirement?.available && Number.isFinite(requirement.amount);
  const complete = !current;
  const nextItems = items.slice(selectedIndex).filter(item => !unlocked(item)).slice(0, 3);
  const currentLoadout = current && slot ? { ...loadout, [slot]: current.id } as Loadout : loadout;
  return <div className="progress-rail">
    <div className="progress-art">{slot && current ? <PartPreview slot={slot} id={current.id} loadout={currentLoadout} reduced={reduced} /> : <span aria-hidden="true">✓</span>}</div>
    <div className="progress-track-copy"><span className="eyebrow">{title}</span><strong>{complete ? `${currency} collection complete` : current!.name}</strong>
      {complete ? <span>{balance} {currency} collected. All catalog rewards are owned.</span>
        : configured ? <><progress aria-label={`Progress toward ${current!.name}`} value={Math.min(balance, requirement!.amount)} max={requirement!.amount} /><span>{balance} / {requirement!.amount} {currency} · {Math.max(0, requirement!.amount - balance)} to go</span></>
          : <span className="pending-requirement">Unlock amount awaits parent playtesting. {balance} {currency} collected.</span>}
      {nextItems.length > 0 && <div className="builder-nexthints" aria-label={`Next ${nextItems.length} ${track} rewards`}>
        {nextItems.map(item => {
          const nextSlot = catalogSlotForItem(item.id), nextRequirement = requirementForOrdinal(track, items.indexOf(item) + 1);
          return <div className="builder-nexthint" key={item.id}>
            {nextSlot && <PartPreview slot={nextSlot} id={item.id} loadout={{ ...loadout, [nextSlot]: item.id } as Loadout} reduced={reduced} />}
            <strong>{item.name}</strong><span>{nextRequirement.available ? `${nextRequirement.amount} ${currency}` : 'Amount not set'}</span>
          </div>;
        })}
      </div>}
    </div>
  </div>;
}

export function ShipBuilder({ loadout, stars, ownedParts, salvage = 0, ownedCosmetics = [], ready, reduced, effectsVolume = .35, onEquip, onBack }: {
  loadout: Loadout; stars: number; ownedParts: string[]; salvage?: number; ownedCosmetics?: string[]; ready: boolean; reduced: boolean; effectsVolume?: number;
  onEquip: (loadout: Loadout) => Promise<void>;
  onBack: () => void;
}) {
  const [draft, setDraft] = useState(loadout), [saving, setSaving] = useState(false), [error, setError] = useState(''), [activeSlot, setActiveSlot] = useState<LoadoutSlot>('hull');
  const [audioError, setAudioError] = useState('');
  const queue = useRef<Promise<void>>(Promise.resolve());
  const previewAudio = useMemo(() => new AudioPreview(), []);
  useEffect(() => () => previewAudio.cancel(), [previewAudio]);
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
  function tryEffect(slot: LoadoutSlot, id: string) {
    const kind = slot === 'power' ? 'pulses' : 'weapons', slug = id.slice(id.indexOf('.') + 1);
    if (previewAudio.otherAudioActive) { setAudioError('Wait until the spoken prompt or reading finishes before trying an effect.'); return; }
    if (effectsVolume <= 0) { setAudioError('Effects are muted. Adjust Effects volume in Parent settings to hear a preview.'); return; }
    setAudioError('');
    void previewAudio.playFile(`/assets/expansion/audio/${kind}/${slug}.wav`, Math.min(1, Math.max(0, effectsVolume)) * .42).catch(() => setAudioError('Audio preview is unavailable on this device.'));
  }
  const visibleItems = (slot: LoadoutSlot) => equipment[slot].filter(item => catalogById.has(item.id) || item.id === 'decal.none'
    || isPartUnlocked(slot, item.id, stars, ownedParts, salvage, ownedCosmetics));
  const slotItems = visibleItems(activeSlot);
  const selectedItem = useMemo(() => equipment[activeSlot]?.find(item => item.id === draft[activeSlot]), [activeSlot, draft]);
  const previewLabel = `${shipName(draft)} ship. ${mapName(draft)} map.`;

  return <main className={`builder-page ${reduced ? 'reduced-preview' : ''}`}>
    <header className="builder-page-header"><div><p className="eyebrow">SHIPYARD / PROFILE COLLECTION</p><h1 id="builder-heading">Build your ship</h1><p>Choose a part to equip it right away. Every locked part shows its collection progress.</p></div><button className="button secondary" disabled={saving} onClick={onBack}>Back to hangar</button></header>
    <p className="feedback builder-save-status" role="status">{saving ? 'Saving your ship…' : error || `${stars} Adventure Stars · ${salvage} Salvage`}</p>
    {error && <button className="button secondary retry-save" disabled={!ready || saving} onClick={() => void retry()}>Retry save</button>}
    {audioError && <p role="status">{audioError}</p>}
    <ProgressRail stars={stars} ownedParts={ownedParts} salvage={salvage} ownedCosmetics={ownedCosmetics} loadout={draft} reduced={reduced} />
    <nav className="builder-tabs" aria-label="Ship part categories">{slots.map(slot => <button key={slot} type="button" data-slot={slot} aria-pressed={activeSlot === slot} onClick={() => setActiveSlot(slot)}>{slotTitle(slot)} <span>{visibleItems(slot).length}</span></button>)}</nav>
    <div className="builder-orbit-layout">
      <section className="builder-category builder-items" aria-label={`${slotTitle(activeSlot)} options`}>
        <h2><span aria-hidden="true">{icons[activeSlot]}</span>{activeSlot === 'paintAccent' ? 'Accent palette' : slotTitle(activeSlot)}</h2>
        {descriptions[activeSlot] && <p>{descriptions[activeSlot]}</p>}
        <div className="part-grid">{slotItems.map(item => {
          const locked = !isPartUnlocked(activeSlot, item.id, stars, ownedParts, salvage, ownedCosmetics), selected = draft[activeSlot] === item.id;
          const previewLoadout = { ...draft, [activeSlot]: item.id } as Loadout;
          const cost = isCosmeticSlot(activeSlot) ? item.salvage : item.stars, currency = isCosmeticSlot(activeSlot) ? 'Salvage' : 'Adventure Stars';
          const configured = Number.isFinite(cost);
          return <article key={item.id} className={`part-card ${selected ? 'selected' : ''} ${locked ? 'locked' : ''}`}>
            <button type="button" data-item-id={item.id} aria-pressed={selected} aria-label={`${item.name}, ${locked ? configured ? `locked, ${Math.max(0, cost - (isCosmeticSlot(activeSlot) ? salvage : stars))} ${currency} remaining` : 'locked, unlock amount not configured' : selected ? 'equipped' : 'available'}`}
              disabled={locked || !ready || saving} onClick={() => select(activeSlot, item.id)}>
              <PartPreview slot={activeSlot} id={item.id} loadout={previewLoadout} reduced={reduced} />
              <strong>{item.name}</strong>
              <small>{locked ? configured ? `${Math.max(0, cost - (isCosmeticSlot(activeSlot) ? salvage : stars))} ${currency} to go` : 'Unlock amount not set' : selected ? 'Equipped' : 'Available'}</small>
            </button>
            {(activeSlot === 'weapon' || (activeSlot === 'power' && item.id.startsWith('pulse.'))) && <button type="button" className="button secondary try-effect" onClick={() => tryEffect(activeSlot, item.id)} aria-label={`Try ${item.name} audio effect`}>Try effect · audio</button>}
          </article>;
        })}</div>
      </section>
      <section className={`builder-center builder-map-${draft.map} ${reduced ? 'reduced-preview' : ''}`} aria-label="Current ship preview" data-testid="builder-preview" data-loadout={JSON.stringify(draft)}>
        <div className="builder-map-art"><MapPreview id={draft.map} /></div>
        <span className={`builder-aura power-${draft.power ?? 'pulse.nova-burst'}`} aria-hidden="true" />
        <WeaponPreviewForBuilder loadout={draft} reduced={reduced} />
        <TrailPreview id={draft.trail} reduced={reduced} />
        <ModularShip loadout={draft} label={previewLabel} />
        <div className="builder-caption"><strong>{shipName(draft)}</strong><span>{mapName(draft)} · {selectedItem?.name ?? 'Ship ready'}</span></div>
      </section>
    </div>
    <p className="fine-print">Adventure Stars unlock weapon patterns, maps and Pulse abilities. Salvage unlocks visual ship parts. Cosmetics keep the same hitbox. Weapons and Pulse effects only run in post-answer combat.</p>
  </main>;
}

function WeaponPreviewForBuilder({ loadout, reduced }: { loadout: Loadout; reduced: boolean }) {
  return <div className={`builder-effect builder-effect-${loadout.weapon} ${reduced ? 'effect-reduced' : ''}`} aria-hidden="true"><PartPreview slot="weapon" id={loadout.weapon} loadout={loadout} reduced={reduced} /></div>;
}

const defaultLoadout: Loadout = { hull: 'hull.scout', wings: 'wing.stub-fins', trail: 'trail.amber-jet', paint: 'palette.sky-pilot', paintAccent: 'palette.sky-pilot', weapon: 'weapon.pulse-blaster', decal: 'decal.none', map: 'map.starfield', power: 'pulse.nova-burst', canopy: 'canopy.glass-drop', nozzle: 'nozzle.single-jet' };
