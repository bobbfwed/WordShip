import { useEffect, useRef, useState } from 'react';
import defaults from '../../default-config.json';
import type { FlightScene } from './scenes/FlightScene';
import { mapName, shipName, type Loadout } from '../learning/progression';

type Props = { paused: boolean; onPause: () => void; loadout: Loadout; salvageMode?: boolean; onSalvage?: (id: string) => void };

export function FlightDeck({ paused, onPause, loadout, salvageMode = false, onSalvage = () => {} }: Props) {
  const surface = useRef<HTMLDivElement>(null);
  const scene = useRef<FlightScene | undefined>(undefined);
  const pauseCallback = useRef(onPause);
  const salvageCallback = useRef(onSalvage);
  const pausedRef = useRef(paused);
  const [error, setError] = useState('');
  const [focused, setFocused] = useState(false);
  pauseCallback.current = onPause;
  salvageCallback.current = onSalvage;
  pausedRef.current = paused;

  useEffect(() => {
    let disposed = false;
    let destroy: (() => void) | undefined;
    const element = surface.current!;
    void Promise.all([import('phaser'), import('./scenes/FlightScene')]).then(([{ default: Phaser }, module]) => {
      if (disposed) return;
      const flight = new module.FlightScene(element, () => pauseCallback.current(), loadout, salvageMode, id => salvageCallback.current(id));
      scene.current = flight;
      const game = new Phaser.Game({
        type: Phaser.AUTO, parent: element,
        width: defaults.display.logicalWidth, height: defaults.display.logicalHeight,
        pixelArt: true, roundPixels: true, backgroundColor: '#080f24',
        scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
        input: { windowEvents: false, keyboard: { capture: [] } }, scene: flight,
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
      element.scrollIntoView({ block: 'center' });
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
  }, [loadout, salvageMode]);

  useEffect(() => { scene.current?.setPaused('explicit', paused); }, [paused]);

  return <div className="flight-frame">
    <div className="flight-surface" ref={surface} tabIndex={0} role="group"
      aria-label="Flight area. Use WASD, arrow keys, or drag to steer. Escape pauses." data-testid="flight-area" />
    {error && <div className="flight-overlay" role="alert">{error}</div>}
    {!error && (!focused || paused) && <div className="flight-overlay" aria-live="polite">
      <span className="orbit-symbol">✦</span>
      <strong>{paused ? 'Taking a break' : 'Ready, pilot?'}</strong>
      <span>{paused ? 'Resume when you’re ready.' : 'Tap the flight area to steer.'}</span>
    </div>}
    {salvageMode && <button className="salvage-fire" onPointerDown={event => { event.preventDefault(); surface.current?.focus({ preventScroll: true }); scene.current?.setFiring(true); }} onPointerUp={() => scene.current?.setFiring(false)} onPointerLeave={() => scene.current?.setFiring(false)}>Fire</button>}
    <div className="flight-caption">{shipName(loadout).toUpperCase()} / {mapName(loadout).toUpperCase()}</div>
  </div>;
}
