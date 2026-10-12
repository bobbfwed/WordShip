import { shipArt, type Loadout, type LoadoutSlot } from '../learning/progression';

export function PartPreview({ slot, id, loadout }: { slot: LoadoutSlot; id: string; loadout: Loadout }) {
  if (slot === 'map') return <span className={`part-preview part-map map-${id}`} aria-hidden="true"><svg viewBox="0 0 120 90">
    {id === 'ice' ? <><path d="M0 18L30 6 52 24 35 42 5 36ZM58 46L88 20 116 32 120 70 85 86Z" fill="#9bdeee" /><path d="M0 54L34 50 52 78M60 16L70 36 54 56" fill="none" stroke="#e0f8ff" strokeWidth="4" /></>
      : id === 'magma' ? <><path d="M-8 16L44 30 74 8 128 34M-8 68L40 50 86 80 126 64" fill="none" stroke="#ffac52" strokeWidth="12" /><path d="M-8 16L44 30 74 8 128 34M-8 68L40 50 86 80 126 64" fill="none" stroke="#ffe7a0" strokeWidth="3" /></>
      : <>{[[14, 18], [45, 10], [84, 24], [112, 65], [24, 74], [69, 64]].map(([x, y]) => <path key={x} d={`M${x} ${y - 5}v10m-5-5h10`} stroke="#a2d5ff" strokeWidth="2" />)}</>}
  </svg></span>;
  if (slot === 'power') return <span className={`part-preview part-power power-${id}`} aria-hidden="true"><svg viewBox="0 0 120 90" fill="none" stroke="currentColor" strokeWidth="4">
    {id === 'shield' ? <><path d="M60 7L93 24 90 60 60 84 30 60 27 24Z" fill="currentColor" fillOpacity=".15" /><path d="M47 43l10 11 20-24" /></>
      : id === 'slow' ? <><circle cx="60" cy="45" r="34" strokeDasharray="9 7" /><path d="M45 25h30L45 65h30Z" /></>
      : id === 'magnet' ? <><path d="M36 23v27a24 24 0 0 0 48 0V23H69v27a9 9 0 0 1-18 0V23Z" fill="currentColor" fillOpacity=".15" /><path d="M19 12l7 7m75-7-7 7M8 43h15m74 0h15" /></>
      : <><circle cx="60" cy="45" r="20" /><path d="M60 3v14m0 56v14M18 45h14m56 0h14M30 15l10 10m40 40 10 10M30 75l10-10m40-40 10-10" /></>}
  </svg></span>;
  return <span className={`part-preview part-ship part-${slot} ${slot === 'trail' ? `preview-trail-${id}` : ''}`} aria-hidden="true">
    <img src={shipArt(loadout)} alt="" />{slot === 'trail' && <i />}
    {slot === 'weapon' && <svg className="part-weapon-pattern" viewBox="0 0 120 90" fill="none" stroke={id === 'prism' ? '#dac0ff' : '#a6ffff'} strokeWidth={id === 'prism' ? 12 : 3}>
      {(id === 'twin' ? [44, 76] : [60]).map(x => <path key={x} d={`M${x} 30V3`} />)}
    </svg>}
  </span>;
}
