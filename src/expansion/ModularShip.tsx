import { useEffect, useRef, useState } from 'react';
import { canonicalItemId, type Loadout } from '../learning/progression';
import { composeShipCanvas } from './shipRenderer';

export function ModularShip({ loadout, className = '', label = 'Modular ship' }: { loadout: Loadout; className?: string; label?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    void composeShipCanvas(loadout).then(source => {
      if (alive) setError('');
      const canvas = canvasRef.current, context = canvas?.getContext('2d');
      if (alive && canvas && context) { context.imageSmoothingEnabled = false; context.clearRect(0, 0, 96, 96); context.drawImage(source, 0, 0); }
    }).catch(reason => { if (alive) setError(reason instanceof Error ? reason.message : 'Ship preview unavailable.'); });
    return () => { alive = false; };
  }, [loadout.hull, loadout.wings, loadout.paint, loadout.paintAccent, loadout.canopy, loadout.nozzle, loadout.decal]);
  return error ? <span className={`modular-ship ship-preview-error ${className}`} role="img" aria-label={`${label}. ${error}`}>Preview unavailable</span>
    : <canvas ref={canvasRef} className={`modular-ship ${className}`} width={96} height={96} role="img" aria-label={label} />;
}

export function MapPreview({ id, className = '' }: { id: string; className?: string }) {
  const slug = canonicalItemId('map', id).replace(/^map\./, '');
  const url = `/assets/expansion/maps/${slug}`;
  return <span className={`expansion-map-preview ${className}`} aria-hidden="true">
    <img className="map-far" src={`${url}/far.png`} alt="" loading="lazy" />
    <img className="map-mid" src={`${url}/mid.png`} alt="" loading="lazy" />
    <img className="map-near" src={`${url}/near.png`} alt="" loading="lazy" />
  </span>;
}
