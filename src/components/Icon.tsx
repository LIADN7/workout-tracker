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
