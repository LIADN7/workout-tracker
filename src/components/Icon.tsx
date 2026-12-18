const PATHS = {
  back: 'M9 5l7 7-7 7',
  forward: 'M15 5l-7 7 7 7',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  play: 'M8 5.5v13l10.5-6.5z',
  pause: 'M8 5.5v13M16 5.5v13',
  reset: 'M5 12a7 7 0 1 0 2.2-5.1M7.5 3v4.2h4.2',
  bell: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5h4',
  bellOff:
    'M6 16.5V11c0-1 .2-1.9.7-2.7M9 5.8A6 6 0 0 1 18 11v4M19.5 18h-15l1.5-1.5M10 20.5h4M4 4l16 16',
  chevron: 'M6 9.5l6 6 6-6',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  dumbbell: 'M3 10v4M6 7v10M6 12h12M18 7v10M21 10v4',
  history: 'M12 7.5V12l3 2M4.5 12A7.5 7.5 0 1 0 7 6.4M4.5 4.5v3.5H8',
  cloudCheck:
    'M7.5 18.5a4 4 0 0 1-.6-8A5.5 5.5 0 0 1 17.5 9a4.8 4.8 0 0 1 0 9.5zM9 13.5l2.2 2.2 3.8-4',
  cloudUp:
    'M7.5 18.5a4 4 0 0 1-.6-8A5.5 5.5 0 0 1 17.5 9a4.8 4.8 0 0 1 0 9.5M12 19.5v-7M9.5 15l2.5-2.5 2.5 2.5',
  device: 'M8 3.5h8v17H8zM11 17.5h2',
  alert: 'M12 4.5l8.5 15h-17zM12 10.5v4M12 17v.2',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.8v4.4M9 14.8v4.4',
  trend: 'M4 17l5-5 3.5 3.5L20 8M15 8h5v5',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  up: 'M6 14.5l6-6 6 6',
  down: 'M6 9.5l6 6 6-6',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  trash: 'M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13',
  copy: 'M9 9h10v11H9zM15 9V4H5v11h4',
  archive: 'M4 5h16v4H4zM6 9v10h12V9M10 13h4',
  swap: 'M7 8h12l-3-3M17 16H5l3 3',
  link: 'M10 14a4 4 0 0 0 5.6 0l3-3a4 4 0 0 0-5.6-5.6l-1 1M14 10a4 4 0 0 0-5.6 0l-3 3a4 4 0 0 0 5.6 5.6l1-1',
  unlink: 'M10 14a4 4 0 0 0 5.6 0M14 10a4 4 0 0 0-5.6 0M4 4l16 16',
  close: 'M6 6l12 12M18 6L6 18',
  lock: 'M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z',
  save: 'M5 4h12l2 2v14H5zM8 4v5h7V4M8 20v-6h8v6',
} as const;

export type IconName = keyof typeof PATHS;

/** Decorative line icon; the surrounding control always provides the accessible name. */
export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  );
}
