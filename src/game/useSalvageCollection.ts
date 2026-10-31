import { useEffect, useRef, useState } from 'react';
import type { CollectedSalvage } from './salvagePickups';
import type { SalvageArrival } from './SalvageCounter';

export function useSalvageCollection(award: (id: string) => Promise<number>, onPending: (pending: boolean) => void) {
  const callbacks = useRef({ award, onPending }); callbacks.current = { award, onPending };
  const pending = useRef(new Map<string, CollectedSalvage>()), writing = useRef(new Set<string>());
  const [arrivals, setArrivals] = useState<SalvageArrival[]>([]);
  const [error, setError] = useState('');
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  function collect(item: CollectedSalvage) {
    if (writing.current.has(item.id)) return;
    pending.current.set(item.id, item); writing.current.add(item.id); callbacks.current.onPending(true);
    void callbacks.current.award(item.id).then(count => {
      pending.current.delete(item.id);
      if (mounted.current) {
        setArrivals(current => [...current.slice(-15), { ...item, count }]);
        if (!pending.current.size) setError('');
      }
    }).catch(() => { if (mounted.current) setError('Salvage could not be saved. Retry saving before leaving.'); })
      .finally(() => { writing.current.delete(item.id); if (mounted.current) callbacks.current.onPending(pending.current.size > 0); });
  }
  return { arrivals, error, collect, retry: () => { for (const item of pending.current.values()) collect(item); } };
}
