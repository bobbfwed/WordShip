import type { SVGProps } from 'react';

export type UiIconName =
  | 'play' | 'build' | 'home' | 'back' | 'next' | 'previous' | 'menu' | 'parent'
  | 'sound' | 'soundOff' | 'replay' | 'help' | 'power' | 'pause' | 'star' | 'salvage'
  | 'check' | 'lock' | 'words' | 'phonics' | 'math' | 'spelling' | 'flight' | 'settings'
  | 'close' | 'weapon' | 'map' | 'hull' | 'wings' | 'trail' | 'paint' | 'accent' | 'decal'
  | 'canopy' | 'nozzle' | 'collection';

type Props = Omit<SVGProps<SVGSVGElement>, 'name' | 'width' | 'height'> & {
  name: UiIconName;
  size?: number;
};

const shapes: Record<UiIconName, React.ReactNode> = {
  play: <path d="M8 5v14l11-7z" fill="currentColor" stroke="none" />,
  build: <><path d="m14.7 6.3 3-3 3 3-3 3"/><path d="m16.2 7.8-8.7 8.7a2.1 2.1 0 0 1-3-3l8.7-8.7"/><path d="m4.8 19.2 2-2"/></>,
  home: <><path d="m3 10 9-7 9 7"/><path d="M5 9v12h14V9M9 21v-7h6v7"/></>,
  back: <><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></>,
  next: <><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></>,
  previous: <><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></>,
  menu: <><path d="M4 6h16M4 12h16M4 18h16"/></>,
  parent: <><circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2z"/></>,
  sound: <><path d="M4 10v4h4l5 4V6l-5 4z"/><path d="M16 9a5 5 0 0 1 0 6M18.5 6.5a8.5 8.5 0 0 1 0 11"/></>,
  soundOff: <><path d="M4 10v4h4l5 4V6l-5 4z"/><path d="m17 9 5 6m0-6-5 6"/></>,
  replay: <><path d="M4 11a8 8 0 1 1 1.7 5"/><path d="M4 5v6h6M12 8v4l3 2"/></>,
  help: <><circle cx="12" cy="12" r="9"/><path d="M9.7 9a2.4 2.4 0 1 1 4.4 1.3c-1.3 1.4-2.1 1.5-2.1 3.2M12 17.5v.1"/></>,
  power: <><path d="M12 2v10"/><path d="M6.2 5.8a8 8 0 1 0 11.6 0"/></>,
  pause: <><path d="M8 5h3v14H8zM15 5h3v14h-3z" fill="currentColor" stroke="none"/></>,
  star: <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z"/>,
  salvage: <><path d="M12 3 21 8v8l-9 5-9-5V8z"/><path d="m3.5 8.2 8.5 5 8.5-5M12 13v8"/></>,
  check: <path d="m4 12 5 5L20 6"/>,
  lock: <><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></>,
  words: <><path d="M4 6h16M4 12h11M4 18h16"/><path d="M18 10v5m-2.5-2.5h5"/></>,
  phonics: <><path d="M4 10v4h4l5 4V6l-5 4z"/><path d="M17 9v6"/><circle cx="17" cy="18" r=".7" fill="currentColor"/></>,
  math: <><path d="M5 7h14M5 17h14M12 3v8m-4 2 8 8m0-8-8 8"/></>,
  spelling: <><path d="M4 5h16v14H4z"/><path d="M8 9h.1M12 9h.1M16 9h.1M8 14h8"/></>,
  flight: <><path d="m12 2 4 9 6 4v3l-8-2-2 6-2-6-8 2v-3l6-4z"/></>,
  settings: <><circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1a1.8 1.8 0 0 1-2.5 2.5l-.1-.1a1.8 1.8 0 0 0-3 .9v.2a1.8 1.8 0 0 1-3.6 0v-.2a1.8 1.8 0 0 0-3-.9l-.1.1a1.8 1.8 0 0 1-2.5-2.5l.1-.1a1.8 1.8 0 0 0-.9-3h-.2a1.8 1.8 0 0 1 0-3.6h.2a1.8 1.8 0 0 0 .9-3l-.1-.1a1.8 1.8 0 0 1 2.5-2.5l.1.1a1.8 1.8 0 0 0 3-.9v-.2a1.8 1.8 0 0 1 3.6 0v.2a1.8 1.8 0 0 0 3 .9l.1-.1a1.8 1.8 0 0 1 2.5 2.5l-.1.1a1.8 1.8 0 0 0 .9 3h.2a1.8 1.8 0 0 1 0 3.6h-.2a1.8 1.8 0 0 0-.9 3z"/></>,
  close: <><path d="m6 6 12 12M18 6 6 18"/></>,
  weapon: <><path d="m3 21 9-9M14 5l5 5M11 8l5-5 6 6-5 5"/><path d="m5 15 4 4"/></>,
  map: <><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15m6-12v15"/></>,
  hull: <path d="m12 3 8 13-8 5-8-5z"/>,
  wings: <><path d="m12 4 3 7-3 9-3-9z"/><path d="m9 11-6 4 6 1m6-5 6 4-6 1"/></>,
  trail: <><path d="m17 5 4 4-9 9H8v-4z"/><path d="M4 6h7M3 10h5M3 14h2"/></>,
  paint: <><path d="M12 3a9 9 0 1 0 0 18h1.5a2.5 2.5 0 0 0 1.7-4.3c-.8-.7-.3-2.2.9-2.2H19a3 3 0 0 0 3-3C22 7.7 17.5 3 12 3z"/><path d="M7 11h.1M10 7h.1M15 7h.1"/></>,
  accent: <><path d="M12 3v18M3 12h18"/><circle cx="12" cy="12" r="8"/></>,
  decal: <><path d="m12 3 2.5 5.2L20 9l-4 4 .9 5.7-4.9-2.8-4.9 2.8.9-5.7-4-4 5.5-.8z"/><path d="M4 21h16"/></>,
  canopy: <><path d="M4 17a8 8 0 0 1 16 0z"/><path d="M12 9v8M6 13h12"/></>,
  nozzle: <><path d="M8 3h8v7l3 5-7 6-7-6 3-5z"/><path d="M10 16h4"/></>,
  collection: <><rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/></>,
};

export function UiIcon({ name, size = 24, className, ...props }: Props) {
  return <svg aria-hidden="true" focusable="false" className={className} width={size} height={size}
    viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"
    strokeLinejoin="round" {...props}>{shapes[name]}</svg>;
}
