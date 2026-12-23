/** Iconos de trazo del atlas (24 × 24). Siempre van junto a un texto o a un botón con nombre accesible. */
const D = {
  play: 'M8 5v14l11-7z', pause: 'M8 5v14M16 5v14', next: 'M5 5l9 7-9 7zM18 5v14', restart: 'M4 12a8 8 0 1 0 2.6-5.9M4 4v4.5h4.5',
  back: 'M15 5l-7 7 7 7', body: 'M12 3.2a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.6zM7 10.5h10M12 10v5M12 15l-3 6M12 15l3 6', help: 'M9.2 9a2.9 2.9 0 1 1 4.2 2.6c-.9.5-1.4 1.1-1.4 2.2M12 17.4v.1',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5', search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.4 15.4L20 20', eye: 'M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12zM12 9.3a2.7 2.7 0 1 0 0 5.4 2.7 2.7 0 0 0 0-5.4z',
  eyeOff: 'M4 4l16 16M6.4 7.7C3.9 9.4 2.5 12 2.5 12S6 18.2 12 18.2c1.7 0 3.200-.5 4.500-1.200M10 6c.6-.1 1.300-.2 2-.2 6 0 9.500 6.200 9.500 6.200s-.7 1.300-2.100 2.700',
  ghost: 'M12 3.500a8.500 8.500 0 1 0 0 17M12 3.500v17M15.500 4.300v1M18.500 6.300v1M20.300 9.300v1M20.500 12.500v1M19.500 15.500v1M17 18.300v1', isolate: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z',
  focus: 'M12 5v3M12 16v3M5 12h3M16 12h3M12 10.500a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3z', enter: 'M4 12h11M11 7.500l4.500 4.500L11 16.500M15 4h5v16h-5', cut: 'M4 6l8 4 8-4M4 12l8 4 8-4M4 18l8 3 8-3',
  explode: 'M12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM12 6V2.500M12 21.500V18M6 12H2.500M21.500 12H18M10.500 4L12 2.500 13.500 4M10.500 20l1.500 1.500 1.500-1.500', label: 'M3 6h8M3 12h5M3 18h8M14 6l4 3M11 12h7M14 18l4-3M20 12h.01',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', home: 'M4 11l8-7 8 7M6.500 9.500V20h11V9.500', bookmark: 'M7 4h10v16l-5-4-5 4z', compare: 'M12 3v18M4 7h5M4 12h5M4 17h5M15 7h5M15 12h5M15 17h5', close: 'M6 6l12 12M18 6L6 18',
  menu: 'M4 7h16M4 12h16M4 17h16', info: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 11v5M12 8v.1', hand: 'M8 12V6.500a1.500 1.500 0 0 1 3 0V11M11 10V5a1.500 1.500 0 0 1 3 0v6M14 11V6.500a1.500 1.500 0 0 1 3 0V14c0 4-2.500 6.500-5.500 6.500S7 19 5 14.500c-.7-1.600 1-2.600 2-1.500l1.500 1.500',
  up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6', left: 'M19 12H5M11 6l-6 6 6 6', right: 'M5 12h14M13 6l6 6-6 6', near: 'M12 3v8M8 8l4 4 4-4M4 16h16M7 20h10', far: 'M12 12V4M8 7l4-4 4 4M4 16h16M7 20h10',
  chevron: 'M9 6l6 6-6 6', sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400', moon: 'M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z',
  tour: 'M5 5l14 7-6 1.500L11 20z', stop: 'M7 7h10v10H7z',
} as const;
export type IconName = keyof typeof D;
export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="ai" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={D[name]} fill={name === 'play' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
