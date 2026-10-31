import { useEffect, useRef, useState } from 'react';
import defaults from '../../default-config.json';
import type { FlightScene } from './scenes/FlightScene';
import { mapName, shipName, type Loadout } from '../learning/progression';
import type { WordAudio } from '../audio/words';
import { UiIcon } from '../app/UiIcon';
import { useSalvageCollection } from './useSalvageCollection';
import { SalvageCounter } from './SalvageCounter';
import { useMobilePlayLock } from '../platform/MobilePlayLock';

type Props = { paused: boolean; onPause: () => void; loadout: Loadout; audio?: WordAudio; reduced?: boolean; salvageMode?: boolean; salvageCount?: number; onSalvage?: (id: string) => Promise<number>; onSavingChange?: (pending: boolean) => void };

export function FlightDeck({ paused, onPause, loadout, audio, reduced = false, salvageMode = false, salvageCount = 0, onSalvage = async () => salvageCount, onSavingChange = () => {} }: Props) {
  const surface = useRef<HTMLDivElement>(null);
  const scene = useRef<FlightScene | undefined>(undefined);
  const playLock = useMobilePlayLock();
  useEffect(() => { scene.current?.setPaused('parent-lock', playLock.dialogOpen); }, [playLock.dialogOpen]);
  const pauseCallback = useRef(onPause);
  const collection = useSalvageCollection(onSalvage, onSavingChange);
  const collectRef = useRef(collection.collect); collectRef.current = collection.collect;
  useEffect(() => { scene.current?.setPaused('salvage-write', Boolean(collection.error)); }, [collection.error]);
  const pausedRef = useRef(paused);
  const [error, setError] = useState('');
  const [focused, setFocused] = useState(false);
  pauseCallback.current = onPause;
  pausedRef.current = paused;

  useEffect(() => {
    let disposed = false;
    let destroy: (() => void) | undefined;
    const element = surface.current!;
    void Promise.all([import('phaser'), import('./scenes/FlightScene')]).then(([{ default: Phaser }, module]) => {
      if (disposed) return;
      const flight = new module.FlightScene(element, () => pauseCallback.current(), loadout, salvageMode, item => collectRef.current(item), audio, reduced);
      scene.current = flight;
      const game = new Phaser.Game({
        type: Phaser.AUTO, parent: element,
        width: defaults.display.logicalWidth, height: defaults.display.logicalHeight,
        pixelArt: true, roundPixels: true, backgroundColor: '#080f24',
        scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
        input: { windowEvents: false, keyboard: { target: element, capture: [] } }, scene: flight,
        audio: { noAudio: true },
      });
      const visibility = () => flight.setPaused('background', document.hidden);
      const focus = () => { setFocused(true); flight.setPaused('focus', false); };
      const blur = () => { setFocused(false); flight.setPaused('focus', true); };
      const capture = (event: PointerEvent) => {
        if (event.target !== element && !(event.target instanceof HTMLCanvasElement)) return;
        element.focus({ preventScroll: true });
        (event.target as HTMLElement).setPointerCapture(event.pointerId);
      };
      const cancelled = () => pauseCallback.current();
      element.addEventListener('focus', focus);
      element.addEventListener('blur', blur);
      element.addEventListener('pointerdown', capture);
      element.addEventListener('pointercancel', cancelled);
      document.addEventListener('visibilitychange', visibility);
      flight.setPaused('explicit', pausedRef.current);
      visibility();
      destroy = () => {
        document.removeEventListener('visibilitychange', visibility);
        element.removeEventListener('focus', focus);
        element.removeEventListener('blur', blur);
        element.removeEventListener('pointerdown', capture);
        element.removeEventListener('pointercancel', cancelled);
        game.destroy(true);
        scene.current = undefined;
      };
    }).catch(() => { if (!disposed) setError('The flight scene could not load. Refresh to try again.'); });
    return () => { disposed = true; destroy?.(); };
  }, [loadout, salvageMode, audio, reduced]);

  useEffect(() => {
    scene.current?.setPaused('explicit', paused);
    if (!paused && scene.current) surface.current?.focus({ preventScroll: true });
  }, [paused]);

  return <div className="flight-frame">
    <div className="flight-surface" ref={surface} tabIndex={0} role="group"
      aria-label="Flight area. Use WASD, arrow keys, or drag to steer. Escape pauses." data-testid="flight-area" />
    {error && <div className="flight-overlay" role="alert">{error}</div>}
    {!error && (!focused || paused) && <div className="flight-overlay" aria-live="polite">
      <UiIcon name={paused ? 'pause' : 'flight'} size={42} />
      <strong>{paused ? 'Paused' : 'Go!'}</strong>
      <span className="sr-only">{paused ? 'Resume when you’re ready.' : 'Tap the flight area to steer.'}</span>
    </div>}
    {salvageMode && <SalvageCounter count={salvageCount} arrivals={collection.arrivals} surface={surface} reduced={reduced} />}
    {salvageMode && collection.error && <div className="salvage-run-status" role="alert"><p>{collection.error}</p><button className="button secondary" onClick={() => { surface.current?.focus({ preventScroll: true }); collection.retry(); }}>Retry Salvage saving</button></div>}
    <div className="flight-caption sr-only">{shipName(loadout).toUpperCase()} / {mapName(loadout).toUpperCase()}</div>
  </div>;
}
