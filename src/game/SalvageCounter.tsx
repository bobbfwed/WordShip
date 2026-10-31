import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { UiIcon } from '../app/UiIcon';
import { createPortal } from 'react-dom';
import type { CollectedSalvage } from './salvagePickups';
import './salvage-counter.css';

export type SalvageArrival = CollectedSalvage & { count: number };
export function SalvageCounter({ count, arrivals, surface, reduced }: { count: number; arrivals: SalvageArrival[];
  surface: React.RefObject<HTMLDivElement | null>; reduced: boolean }) {
  const counter = useRef<HTMLSpanElement>(null);
  const [display, setDisplay] = useState(count);
  const [flights, setFlights] = useState<Array<SalvageArrival & { dx: number; dy: number; sx: number; sy: number }>>([]);
  const seen = useRef(new Set<string>()), timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => () => { for (const timer of timers.current) clearTimeout(timer); timers.current.clear(); }, []);
  useEffect(() => {
    const fresh = arrivals.filter(item => !seen.current.has(item.id));
    if (!fresh.length) { if (!arrivals.length) setDisplay(count); return; }
    for (const item of fresh) seen.current.add(item.id);
    const canvas = surface.current?.querySelector('canvas')?.getBoundingClientRect();
    const target = counter.current?.getBoundingClientRect();
    if (!canvas || !target || !arrivals.length) { setDisplay(count); return; }
    const sx = target.left + target.width / 2, sy = target.top + target.height / 2;
    setFlights(current => [...current, ...fresh.map(item => { const x = canvas.left + item.x / 720 * canvas.width, y = canvas.top + item.y / 1280 * canvas.height;
      return { ...item, sx: reduced ? sx : x, sy: reduced ? sy : y, dx: reduced ? 0 : sx - x, dy: reduced ? 0 : sy - y }; })]);
    const ids = new Set(fresh.map(item => item.id));
    const timer = setTimeout(() => {
      setDisplay(current => Math.max(current, ...fresh.map(item => item.count)));
      setFlights(current => current.filter(item => !ids.has(item.id))); timers.current.delete(timer);
    }, reduced ? 140 : 600);
    timers.current.add(timer);
  }, [arrivals, count, reduced, surface]);
  return <><span className="salvage-counter" ref={counter} aria-label={`${display} Salvage`} data-testid="salvage-counter"><UiIcon name="salvage" size={18} /><strong>{display}</strong></span>
    {createPortal(flights.map(item => <span key={item.id} aria-hidden="true" className={`salvage-flight${reduced ? ' calm-salvage' : ''}`} style={{ left: item.sx, top: item.sy,
      '--salvage-dx': `${item.dx}px`, '--salvage-dy': `${item.dy}px` } as CSSProperties}><UiIcon name="salvage" size={22} /></span>), document.body)}</>;
}
