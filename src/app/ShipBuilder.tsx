import { useEffect, useMemo, useRef, useState } from 'react';
import { equipment, equipmentSlotOrder, isPartUnlocked, isCosmeticSlot, mapName, requirementForOrdinal, shipName, catalogSlotForItem, catalogSlotNames, type Loadout, type LoadoutSlot } from '../learning/progression';
import { catalogById, cosmeticUnlockIds, gameplayUnlockIds, type CatalogTrack, type CatalogCategory } from '../expansion/catalog';
import { PartPreview, TrailPreview } from './PartPreview';
import { ModularShip, MapPreview } from '../expansion/ModularShip';
import { AudioPreview } from '../audio/preview';
import { UiIcon, type UiIconName } from './UiIcon';
import '../expansion/expansion-builder.css';
import './builder-child.css';

const iconFor: Record<LoadoutSlot, UiIconName> = { hull: 'hull', wings: 'wings', trail: 'trail', paint: 'paint', paintAccent: 'accent', weapon: 'weapon', decal: 'decal', map: 'map', power: 'power', canopy: 'canopy', nozzle: 'nozzle' };
const slots = equipmentSlotOrder.filter(slot => equipment[slot]?.length) as LoadoutSlot[];
const slotTitle = (slot: LoadoutSlot) => { if (slot === 'decal') return 'Cockpit decal'; if (slot === 'paint') return 'Primary palette'; if (slot === 'paintAccent') return 'Accent palette'; const category: CatalogCategory = slot === 'wings' ? 'wing' : slot === 'power' ? 'pulse' : slot; return catalogSlotNames[category]; };
const requirements = (track: CatalogTrack) => (track === 'gameplay' ? gameplayUnlockIds : cosmeticUnlockIds)
  .map(id => catalogById.get(id)).filter((item): item is NonNullable<typeof item> => Boolean(item));

export function ProgressRail({ stars, ownedParts = [], salvage = 0, ownedCosmetics = [], loadout = defaultLoadout, reduced = false, compact = false }: { stars: number; ownedParts?: string[]; salvage?: number; ownedCosmetics?: string[]; loadout?: Loadout; reduced?: boolean; compact?: boolean }) {
  return <section className={`progress-rails${compact ? ' progress-rails-compact' : ''}`} aria-label="Hangar unlock progress">
    <ProgressTrack title="NEXT ADVENTURE UPGRADE" balance={stars} currency="Adventure Stars" track="gameplay" owned={ownedParts} loadout={loadout} reduced={reduced} />
    <ProgressTrack title="NEXT SHIP COSMETIC" balance={salvage} currency="Salvage" track="cosmetic" owned={ownedCosmetics} loadout={loadout} reduced={reduced} />
  </section>;
}

function ProgressTrack({ title, balance, currency, track, owned, loadout, reduced }: { title: string; balance: number; currency: string; track: CatalogTrack; owned: string[]; loadout: Loadout; reduced: boolean }) {
  const items = requirements(track), unlocked = (item: (typeof items)[number]) => {
    const slot = catalogSlotForItem(item.id); return Boolean(slot && isPartUnlocked(slot, item.id, track === 'gameplay' ? balance : 0, track === 'gameplay' ? owned : [], track === 'cosmetic' ? balance : 0, track === 'cosmetic' ? owned : []));
  }, selectedIndex = items.findIndex(item => !unlocked(item)), index = selectedIndex < 0 ? items.length : selectedIndex;
  const current = items[index], requirement = current ? requirementForOrdinal(track, index + 1) : undefined;
  const slot = current ? catalogSlotForItem(current.id) : undefined, complete = !current;
  const upcoming = items.slice(index).filter(item => !unlocked(item)).slice(0, 2);
  const previewLoadout = current && slot ? { ...loadout, [slot]: current.id } as Loadout : loadout;
  return <div className="progress-rail">
    <div className="progress-art">{slot && current ? <PartPreview slot={slot} id={current.id} loadout={previewLoadout} reduced={reduced} /> : <span aria-hidden="true">✓</span>}</div>
    <div className="progress-track-copy"><span className="eyebrow">{title}</span><strong>{complete ? `${currency} complete` : current!.name}</strong>
      {complete ? <span>{balance} {currency}</span> : requirement?.available && Number.isFinite(requirement.amount)
        ? <><progress aria-label={`Progress toward ${current!.name}`} value={Math.min(balance, requirement!.amount)} max={requirement!.amount} /><span>{balance} / {requirement!.amount} · {Math.max(0, requirement!.amount - balance)} to go</span></>
        : <span className="pending-requirement">{balance} {currency} · amount unset</span>}
      {upcoming.length > 0 && <div className="builder-nexthints" aria-label={`Next ${upcoming.length} ${track} rewards`}>
        {upcoming.map(item => { const nextSlot = catalogSlotForItem(item.id), nextRequirement = requirementForOrdinal(track, items.indexOf(item) + 1); return <div className="builder-nexthint" key={item.id}>
          {nextSlot && <PartPreview slot={nextSlot} id={item.id} loadout={{ ...loadout, [nextSlot]: item.id } as Loadout} reduced={reduced} />}
          <strong>{item.name}</strong><span>{nextRequirement.available ? `${nextRequirement.amount} ${currency}` : 'Amount unset'}</span>
        </div>; })}
      </div>}
    </div>
  </div>;
}

export function ShipBuilder({ loadout, stars, ownedParts, salvage = 0, ownedCosmetics = [], ready, reduced, effectsVolume = .35, onEquip, onBack }: {
  loadout: Loadout; stars: number; ownedParts: string[]; salvage?: number; ownedCosmetics?: string[]; ready: boolean; reduced: boolean; effectsVolume?: number;
  onEquip: (loadout: Loadout) => Promise<void>; onBack: () => void;
}) {
  const [draft, setDraft] = useState(loadout), [saving, setSaving] = useState(false), [error, setError] = useState(''), [activeSlot, setActiveSlot] = useState<LoadoutSlot>('hull');
  const carouselRef = useRef<HTMLDivElement>(null);
  const pointerFocus = useRef(false);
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
  const visibleItems = (slot: LoadoutSlot) => equipment[slot].filter(item => catalogById.has(item.id) || item.id === 'decal.none' || isPartUnlocked(slot, item.id, stars, ownedParts, salvage, ownedCosmetics));
  const slotItems = visibleItems(activeSlot);
  const unlockedCount = (slot: LoadoutSlot) => visibleItems(slot).filter(item => isPartUnlocked(slot, item.id, stars, ownedParts, salvage, ownedCosmetics)).length;
  useEffect(() => {
    const carousel = carouselRef.current;
    if (!carousel) return;
    carousel.scrollLeft = 0;
    const frame = requestAnimationFrame(() => {
      const selected = carousel.querySelector<HTMLElement>('.part-card.selected');
      if (!selected) return;
      const left = carousel.scrollLeft + selected.getBoundingClientRect().left - carousel.getBoundingClientRect().left - (carousel.clientWidth - selected.offsetWidth) / 2;
      carousel.scrollTo({ left: Math.max(0, left), behavior: 'instant' });
    });
    return () => cancelAnimationFrame(frame);
  }, [activeSlot]);
  const selectedItem = equipment[activeSlot]?.find(item => item.id === draft[activeSlot]);
  const previewLabel = `${shipName(draft)} ship. ${mapName(draft)} map.`;

  return <main className={`builder-page builder-child ${reduced ? 'reduced-preview' : ''}${error ? ' builder-save-error' : ''}`}>
    <header className="builder-page-header"><h1 id="builder-heading">Build ship</h1><button type="button" className="builder-back" aria-label="Back to hangar" disabled={saving} onClick={onBack}><UiIcon name="back" size={22} /><span>Back</span></button></header>
    <div className="builder-status-row"><p className="builder-save-status" role="status" aria-live="polite">{saving ? 'Saving…' : error || `${stars} ★  ·  ${salvage} ◈`}</p>
      {error && <button className="button secondary retry-save" disabled={!ready || saving} onClick={() => void retry()}>Retry save</button>}</div>
    {audioError && <p className="builder-audio-status" role="status">{audioError}</p>}
    <ProgressRail compact stars={stars} ownedParts={ownedParts} salvage={salvage} ownedCosmetics={ownedCosmetics} loadout={draft} reduced={reduced} />
    <div className="builder-stage">
      <section className={`builder-center builder-map-${draft.map} ${reduced ? 'reduced-preview' : ''}`} aria-label="Current ship preview" data-testid="builder-preview" data-loadout={JSON.stringify(draft)}>
        <div className="builder-map-art"><MapPreview id={draft.map} /></div>
        <span className={`builder-aura power-${draft.power ?? 'pulse.nova-burst'}`} aria-hidden="true" />
        <WeaponPreviewForBuilder loadout={draft} reduced={reduced} /><TrailPreview id={draft.trail} reduced={reduced} />
        <ModularShip loadout={draft} label={previewLabel} />
        <div className="builder-caption"><strong>{shipName(draft)}</strong><span>{mapName(draft)} · {selectedItem?.name ?? 'Ship ready'}</span></div>
      </section>
      <section className="builder-picker" aria-label="Ship parts">
        <nav className="builder-tabs" aria-label="Ship part categories">{slots.map(slot => <button key={slot} type="button" data-slot={slot} aria-label={`${slotTitle(slot)}, ${unlockedCount(slot)} of ${visibleItems(slot).length} unlocked`} aria-pressed={activeSlot === slot} onClick={() => setActiveSlot(slot)}><UiIcon name={iconFor[slot]} size={22} /><span className="builder-tab-count" aria-hidden="true">{unlockedCount(slot)}/{visibleItems(slot).length}</span></button>)}</nav>
        <div className="builder-picker-heading"><h2>{slotTitle(activeSlot)}</h2><span aria-live="polite">{unlockedCount(activeSlot)} of {slotItems.length} unlocked</span></div>
        <div className="part-grid" ref={carouselRef} role="region" aria-label={`${slotTitle(activeSlot)} parts carousel`} tabIndex={0}
          onPointerDownCapture={() => { pointerFocus.current = true; }} onClickCapture={() => { pointerFocus.current = false; }}
          onPointerCancelCapture={() => { pointerFocus.current = false; }} onKeyDownCapture={() => { pointerFocus.current = false; }} onFocusCapture={event => {
          // Touch compatibility focus follows pointerup, so keep the target
          // stationary through click. Keyboard
          // focus still reveals the whole card instead of snapping to its neighbor.
          if (pointerFocus.current) return;
          const card = event.target.closest<HTMLElement>('.part-card');
          if (!card) return;
          const carousel = event.currentTarget, bounds = carousel.getBoundingClientRect(), item = card.getBoundingClientRect();
          if (item.left < bounds.left || item.right > bounds.right) carousel.scrollTo({ left: carousel.scrollLeft + item.left - bounds.left - 4, behavior: 'instant' });
        }}>{slotItems.map(item => {
          const locked = !isPartUnlocked(activeSlot, item.id, stars, ownedParts, salvage, ownedCosmetics), selected = draft[activeSlot] === item.id;
          const previewLoadout = { ...draft, [activeSlot]: item.id } as Loadout;
          const cost = isCosmeticSlot(activeSlot) ? item.salvage : item.stars, currency = isCosmeticSlot(activeSlot) ? 'Salvage' : 'Adventure Stars';
          const configured = Number.isFinite(cost);
          return <article key={item.id} className={`part-card ${selected ? 'selected' : ''} ${locked ? 'locked' : ''}`}>
            <button type="button" data-item-id={item.id} data-equipped={selected ? 'true' : 'false'} aria-pressed={selected} aria-label={`${item.name}, ${locked ? configured ? `locked, ${Math.max(0, cost - (isCosmeticSlot(activeSlot) ? salvage : stars))} ${currency} remaining` : 'locked, unlock amount not configured' : selected ? 'equipped' : 'available'}`} disabled={locked || !ready || saving} onClick={() => select(activeSlot, item.id)}>
              <PartPreview slot={activeSlot} id={item.id} loadout={previewLoadout} reduced={reduced} />
              <strong>{item.name}</strong>
              <small>{locked ? configured ? `${Math.max(0, cost - (isCosmeticSlot(activeSlot) ? salvage : stars))} ${isCosmeticSlot(activeSlot) ? 'Salvage' : 'Stars'} left` : 'Amount unset' : selected ? '✓' : 'Equip'}</small>
              {locked && <span className="part-lock" aria-hidden="true"><UiIcon name="lock" size={16} /></span>}
            </button>
            {(activeSlot === 'weapon' || (activeSlot === 'power' && item.id.startsWith('pulse.'))) && <button type="button" className="button secondary try-effect" onClick={() => tryEffect(activeSlot, item.id)} aria-label={`Try ${item.name} audio effect`}>♫</button>}
          </article>;
        })}</div>
      </section>
    </div>
  </main>;
}

function WeaponPreviewForBuilder({ loadout, reduced }: { loadout: Loadout; reduced: boolean }) {
  return <div className={`builder-effect builder-effect-${loadout.weapon} ${reduced ? 'effect-reduced' : ''}`} aria-hidden="true"><PartPreview slot="weapon" id={loadout.weapon} loadout={loadout} reduced={reduced} /></div>;
}

const defaultLoadout: Loadout = { hull: 'hull.scout', wings: 'wing.stub-fins', trail: 'trail.amber-jet', paint: 'palette.sky-pilot', paintAccent: 'palette.sky-pilot', weapon: 'weapon.pulse-blaster', decal: 'decal.none', map: 'map.starfield', power: 'pulse.nova-burst', canopy: 'canopy.glass-drop', nozzle: 'nozzle.single-jet' };
