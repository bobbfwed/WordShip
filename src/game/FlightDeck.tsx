import { useEffect, useRef, useState } from 'react';
import defaults from '../../default-config.json';
import type { FlightScene } from './scenes/FlightScene';
import { mapName, shipName, type Loadout } from '../learning/progression';
import type { WordAudio } from '../audio/words';
import { UiIcon } from '../app/UiIcon';

type Props = { paused: boolean; onPause: () => void; loadout: Loadout; audio?: WordAudio; reduced?: boolean; salvageMode?: boolean; salvageCount?: number; onSalvage?: (id: string) => Promise<void>; onSavingChange?: (pending: boolean) => void };

export function FlightDeck({ paused, onPause, loadout, audio, reduced = false, salvageMode = false, salvageCount = 0, onSalvage = async () => {}, onSavingChange = () => {} }: Props) {
  const surface = useRef<HTMLDivElement>(null);
  const scene = useRef<FlightScene | undefined>(undefined);
  const pauseCallback = useRef(onPause);
  const salvageCallback = useRef(onSalvage);
  const savingCallback = useRef(onSavingChange);
  const pendingAwards = useRef(new Set<string>()), writingAwards = useRef(new Set<string>());
  const [salvageError, setSalvageError] = useState('');
  const pausedRef = useRef(paused);
  const [error, setError] = useState('');
  const [focused, setFocused] = useState(false);
  pauseCallback.current = onPause;
  salvageCallback.current = onSalvage;
  savingCallback.current = onSavingChange;
  pausedRef.current = paused;

  function saveAward(id: string) {
    if (writingAwards.current.has(id)) return;
    pendingAwards.current.add(id); writingAwards.current.add(id); savingCallback.current(true);
    void salvageCallback.current(id).then(() => { pendingAwards.current.delete(id); if (!pendingAwards.current.size) setSalvageError(''); })
      .catch(() => { setSalvageError('Could not save your Salvage. Retry before leaving this run.'); scene.current?.setPaused('salvage-write', true); })
      .finally(() => { writingAwards.current.delete(id); savingCallback.current(pendingAwards.current.size > 0); if (!pendingAwards.current.size) scene.current?.setPaused('salvage-write', false); });
  }

  useEffect(() => {
    let disposed = false;
    let destroy: (() => void) | undefined;
    const element = surface.current!;
    void Promise.all([import('phaser'), import('./scenes/FlightScene')]).then(([{ default: Phaser }, module]) => {
      if (disposed) return;
      const flight = new module.FlightScene(element, () => pauseCallback.current(), loadout, salvageMode, saveAward, audio, reduced);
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
    {salvageMode && <div className="salvage-run-status"><strong aria-label={`${salvageCount} Salvage`}><UiIcon name="salvage" /> {salvageCount}</strong><span className="sr-only">Auto-fire is on. Steer to aim.</span>
      {salvageError && <><p role="alert">{salvageError}</p><button className="button secondary" onClick={() => { surface.current?.focus({ preventScroll: true }); for (const id of pendingAwards.current) saveAward(id); }}>Retry Salvage saving</button></>}
    </div>}
    <div className="flight-caption sr-only">{shipName(loadout).toUpperCase()} / {mapName(loadout).toUpperCase()}</div>
  </div>;
}
