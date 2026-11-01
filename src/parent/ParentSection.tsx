import { type ReactNode } from 'react';

export function ParentSection({ id, title, selected, onSelect, children }: {
  id: string; title: string; selected: string | null; onSelect: (id: string | null) => void; children: ReactNode;
}) {
  return <details className="parent-section" data-parent-section={id} open={selected === id}>
    <summary onClick={event => { event.preventDefault(); onSelect(selected === id ? null : id); }}>{title}</summary>
    <div className="parent-section-content">{children}</div>
  </details>;
}
