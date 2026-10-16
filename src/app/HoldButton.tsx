import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { UiIcon } from './UiIcon';
import './hold-button.css';

type Props = { onOpen: () => void; compact?: boolean };
const HOLD_MS = 3000;
const MAX_DRIFT_PX = 12;

export function HoldButton({ onOpen, compact = false }: Props) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pointer = useRef<{ id: number; x: number; y: number } | undefined>(undefined);
  const active = useRef(false);
  const [holding, setHolding] = useState(false);

  function cancel() {
    clearTimeout(timer.current);
    timer.current = undefined;
    pointer.current = undefined;
    active.current = false;
    setHolding(false);
  }

  function start() {
    if (active.current) return;
    active.current = true;
    setHolding(true);
    timer.current = setTimeout(() => {
      timer.current = undefined;
      pointer.current = undefined;
      active.current = false;
      setHolding(false);
      onOpen();
    }, HOLD_MS);
  }

  useEffect(() => {
    const interrupt = () => cancel();
    const visibility = () => { if (document.hidden) cancel(); };
    window.addEventListener('blur', interrupt);
    document.addEventListener('visibilitychange', visibility);
    return () => { clearTimeout(timer.current); window.removeEventListener('blur', interrupt); document.removeEventListener('visibilitychange', visibility); };
  }, []);

  function pointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
    start();
  }

  function pointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    const origin = pointer.current;
    if (!origin || origin.id !== event.pointerId) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom
      || Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > MAX_DRIFT_PX) cancel();
  }

  return <button type="button" className={`button secondary hold-button${compact ? ' hold-button-compact' : ''}${holding ? ' is-holding' : ''}`}
    data-speech-ignore aria-label="Parent area · hold 3 seconds" title={compact ? 'Parent area · hold 3 seconds' : undefined}
    onContextMenu={event => event.preventDefault()}
    onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={cancel} onPointerCancel={cancel} onLostPointerCapture={cancel}
    onKeyDown={event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); if (!event.repeat) start(); }
    }}
    onKeyUp={event => { if (event.key === 'Enter' || event.key === ' ') cancel(); }}
    onBlur={cancel}>
    {compact ? <><span className="hold-button-ring" aria-hidden="true"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" /></svg></span><UiIcon name="parent" size={20} /></>
      : holding ? 'Keep holding…' : 'Parent area · hold 3 seconds'}
  </button>;
}
