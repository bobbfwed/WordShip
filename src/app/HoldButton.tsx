import { useEffect, useRef, useState } from 'react';

export function HoldButton({ onOpen }: { onOpen: () => void }) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [holding, setHolding] = useState(false);
  function cancel() { clearTimeout(timer.current); timer.current = undefined; setHolding(false); }
  function start() {
    if (timer.current) return;
    setHolding(true);
    timer.current = setTimeout(() => { cancel(); onOpen(); }, 3000);
  }
  useEffect(() => () => clearTimeout(timer.current), []);
  return <button className="button secondary hold-button" data-speech-ignore aria-label="Parent area · hold 3 seconds"
    onPointerDown={start} onPointerUp={cancel} onPointerLeave={cancel} onPointerCancel={cancel}
    onKeyDown={event => { if (['Enter', ' '].includes(event.key)) { event.preventDefault(); start(); } }}
    onKeyUp={cancel} onBlur={cancel}>{holding ? 'Keep holding…' : 'Parent area · hold 3 seconds'}</button>;
}
