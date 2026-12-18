import { useId } from 'react';
import type { MuscleId } from '../../domain/exercise.ts';
import { formatMuscles } from './labels.ts';

/*
 * Front and back body map. The artwork is original and hand-authored: every shape below is a short
 * list of points for the RIGHT half of a symmetrical figure (viewBox 0 0 120 260, centre line x = 60).
 * The helpers turn a point list into a smooth or rounded path and the mirrored list into the left
 * half, so both sides are exactly symmetrical and the data stays small. A stylised educational
 * illustration, not an anatomical or medical diagram.
 *
 * Presentation lives in src/styles/muscleMap.css. The component emits no inline `style` attribute and
 * no `<style>` element (the production Content-Security-Policy forbids both); the only per-instance
 * values are the ids of the hatch pattern and the clip path, which several maps on one page must not
 * share.
 */

type MuscleState = 'primary' | 'secondary' | 'none';

/** A point of a shape; the optional `'c'` marks a sharp corner, any other point is smoothed. */
type Pt = readonly [x: number, y: number, corner?: 'c'];

type Region = { readonly muscle: MuscleId; readonly d: string };

const MID = 60;

const num = (n: number): string => String(Math.round(n * 10) / 10);
const coords = (x: number, y: number): string => `${num(x)} ${num(y)}`;

const mirror = (points: readonly Pt[]): Pt[] =>
  points.map(([x, y, corner]): Pt => (corner ? [2 * MID - x, y, corner] : [2 * MID - x, y]));

const wrap = <T,>(items: readonly T[], index: number): T =>
  items[((index % items.length) + items.length) % items.length] as T;

const direction = (from: Pt, to: Pt): readonly [number, number] => {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const length = Math.hypot(dx, dy) || 1;
  return [dx / length, dy / length];
};

/**
 * Closed smooth curve through the points (cubic Bézier segments, handle length one third of the
 * segment so uneven spacing does not overshoot). Points marked `'c'` stay sharp.
 */
function smooth(points: readonly Pt[]): string {
  const start = wrap(points, 0);
  let d = `M${coords(start[0], start[1])}`;
  for (let i = 0; i < points.length; i += 1) {
    const before = wrap(points, i - 1);
    const from = wrap(points, i);
    const to = wrap(points, i + 1);
    const after = wrap(points, i + 2);
    const handle = Math.hypot(to[0] - from[0], to[1] - from[1]) / 3;
    const [ox, oy] = from[2] ? direction(from, to) : direction(before, to);
    const [ix, iy] = to[2] ? direction(from, to) : direction(from, after);
    d += `C${coords(from[0] + ox * handle, from[1] + oy * handle)} ${coords(
      to[0] - ix * handle,
      to[1] - iy * handle,
    )} ${coords(to[0], to[1])}`;
  }
  return `${d}Z`;
}

/** Closed polygon whose corners are rounded with quadratic curves of (at most) the given radius. */
function rounded(points: readonly Pt[], radius: number): string {
  let d = '';
  for (let i = 0; i < points.length; i += 1) {
    const before = wrap(points, i - 1);
    const corner = wrap(points, i);
    const after = wrap(points, i + 1);
    const back = direction(corner, before);
    const forward = direction(corner, after);
    const backCut = Math.min(radius, Math.hypot(before[0] - corner[0], before[1] - corner[1]) / 2);
    const forwardCut = Math.min(radius, Math.hypot(after[0] - corner[0], after[1] - corner[1]) / 2);
    const start = coords(corner[0] + back[0] * backCut, corner[1] + back[1] * backCut);
    const end = coords(corner[0] + forward[0] * forwardCut, corner[1] + forward[1] * forwardCut);
    d += `${i === 0 ? 'M' : 'L'}${start}Q${coords(corner[0], corner[1])} ${end}`;
  }
  return `${d}Z`;
}

/** Right half in reading order from the top, followed by the mirrored left half going back up. */
const fullLoop = (right: readonly Pt[]): Pt[] => [
  ...right,
  ...mirror(right.filter(([x]) => x !== MID)).reverse(),
];

/** One region per side for the same muscle. */
const pair = (
  muscle: MuscleId,
  right: readonly Pt[],
  build: (points: readonly Pt[]) => string,
): Region[] => [
  { muscle, d: build(right) },
  { muscle, d: build(mirror(right)) },
];

const blob = (muscle: MuscleId, right: readonly Pt[]): Region[] => pair(muscle, right, smooth);
const tile = (muscle: MuscleId, right: readonly Pt[], radius = 1.8): Region[] =>
  pair(muscle, right, (points) => rounded(points, radius));

/** Points of an ellipse whose long axis is tilted by `tilt` degrees (clockwise on screen). */
function ellipse(cx: number, cy: number, rx: number, ry: number, tilt = 0): Pt[] {
  const angle = (tilt * Math.PI) / 180;
  return Array.from({ length: 8 }, (_, i): Pt => {
    const t = (i / 8) * 2 * Math.PI;
    const x = rx * Math.cos(t);
    const y = ry * Math.sin(t);
    return [
      cx + x * Math.cos(angle) - y * Math.sin(angle),
      cy + x * Math.sin(angle) + y * Math.cos(angle),
    ];
  });
}

/* Silhouette (shared by both views) ---------------------------------------------------------- */

const BODY_RIGHT: readonly Pt[] = [
  [65.6, 35, 'c'],
  [66.2, 40.6],
  [67.2, 45],
  [76, 48.6],
  [86, 51.6],
  [94, 53.4],
  [100, 59.2],
  [103.6, 68],
  [105.2, 78],
  [106, 90],
  [106.5, 101],
  [107.6, 111],
  [109, 118],
  [109.4, 125],
  [110.2, 135],
  [111, 145],
  [111.2, 152],
  [113, 158],
  [114.2, 167],
  [113.6, 173.6],
  [111.4, 178.6],
  [108.2, 179.4],
  [106, 174.8],
  [104.6, 166],
  [103.6, 158],
  [102.6, 150],
  [99.6, 138],
  [97, 126],
  [95.6, 115],
  [93.4, 104],
  [90.6, 94],
  [88, 86],
  [86.8, 80, 'c'],
  [85.6, 92],
  [83.8, 104],
  [81.6, 115],
  [80.6, 125],
  [81.8, 134],
  [85, 142],
  [87.4, 150],
  [87.8, 158],
  [86.6, 170],
  [83.8, 182],
  [80.8, 192],
  [79.6, 198],
  [80.4, 205],
  [81.8, 214],
  [81.4, 224],
  [78.8, 234],
  [76.2, 243],
  [78.4, 248.6],
  [82, 252.8],
  [81.4, 257],
  [73, 257.6],
  [67, 256],
  [66.4, 250],
  [67.2, 243],
  [66.6, 232],
  [65.8, 220],
  [65.4, 208],
  [65.4, 198],
  [65.2, 188],
  [64, 176],
  [62.8, 162],
  [61.8, 150],
  [61.2, 145],
  [60, 141, 'c'],
];

const BODY_PATH = smooth(fullLoop(BODY_RIGHT));

const HEAD_PATH = smooth(
  fullLoop([
    [60, 8.5],
    [66.8, 10.5],
    [70.6, 18],
    [69.6, 27],
    [65.2, 34],
    [60, 37.5],
  ]),
);

/* Muscle regions -------------------------------------------------------------------------------
 * Regions may extend past the silhouette: the body outline clips them, so their outer edges follow
 * it exactly. Edges shared between two muscles keep a small gap instead. Where the arm hangs close
 * to the trunk, a region must stop before the arm, otherwise it would be painted onto it.
 */

/** Upper arm: biceps in front, triceps behind. */
const upperArm = ellipse(98.7, 100.5, 10.5, 11.8, -11.3);
const forearm = ellipse(104.2, 132.4, 11.5, 18.6, -8.4);

const frontDelt: readonly Pt[] = [
  [88.8, 58.4, 'c'],
  [94, 55.2],
  [97, 61],
  [98, 70],
  [98, 80],
  [96.6, 86],
  [93.6, 82],
  [91.4, 75],
  [90.6, 66],
];

const rearDelt: readonly Pt[] = [
  [91.6, 59.6, 'c'],
  [95, 56.4],
  [97.6, 62],
  [98.2, 70],
  [98.2, 80],
  [96.8, 86],
  [94, 82],
  [92.4, 75],
  [91.8, 67],
];

const sideDelt: readonly Pt[] = [
  [95.6, 53],
  [103, 55.6],
  [109, 66],
  [108, 88],
  [102, 88.8],
  [100.2, 80],
  [99.8, 68],
  [98, 59.8],
];

const FRONT: readonly Region[] = [
  ...blob('traps', [
    [63.8, 41, 'c'],
    [90, 41],
    [91, 54.4],
    [83, 56],
    [73, 57],
    [65.5, 57],
    [63.8, 52, 'c'],
  ]),
  ...blob('chest', [
    [61.8, 60, 'c'],
    [74, 58.8],
    [86, 60.4],
    [89, 67],
    [88, 76.4],
    [83.6, 84.6],
    [75.6, 88.8],
    [67.6, 88.2],
    [61.8, 83.5, 'c'],
  ]),
  ...blob('front-delts', frontDelt),
  ...blob('side-delts', sideDelt),
  ...blob('biceps', upperArm),
  ...blob('forearms', forearm),
  ...tile('abs', [
    [62.4, 92],
    [71.4, 92],
    [71.4, 101.4],
    [62.4, 101.4],
  ]),
  ...tile('abs', [
    [62.4, 103],
    [71.6, 103],
    [71.6, 112.4],
    [62.4, 112.4],
  ]),
  ...tile('abs', [
    [62.4, 114],
    [71, 114],
    [71, 123.4],
    [62.4, 123.4],
  ]),
  ...tile('abs', [
    [62.4, 125],
    [70.4, 125],
    [69, 134.4],
    [62.4, 135],
  ]),
  ...blob('obliques', [
    [73.4, 96],
    [79, 92.6],
    [86.8, 91.4],
    [88.6, 100],
    [91, 106],
    [92, 130],
    [88, 135],
    [80, 134.4],
    [74.4, 131],
    [73.4, 124],
    [73.4, 108],
  ]),
  ...blob('abductors', [
    [74.6, 148.6],
    [79.4, 142.4],
    [86, 138.4],
    [93, 138.6],
    [93, 159],
    [88, 157.6],
    [83, 153.2],
    [78.4, 150.6],
  ]),
  ...blob('quads', [
    [74.2, 153.2],
    [78.8, 152.4],
    [84.6, 156.2],
    [88.8, 162.6],
    [85.4, 170],
    [82, 180],
    [78.6, 190.2],
    [75.2, 190.4],
    [72.8, 181],
    [72, 168],
    [72.2, 157],
  ]),
  ...blob('adductors', [
    [59, 146.6, 'c'],
    [68, 147],
    [69.8, 156],
    [70, 166],
    [69, 176],
    [66.4, 186],
    [59, 186, 'c'],
  ]),
  ...blob('calves', ellipse(73.4, 222.8, 13, 18)),
];

const BACK: readonly Region[] = [
  ...blob('traps', [
    [61.8, 38, 'c'],
    [70, 38],
    [89, 45],
    [91.5, 50],
    [89.4, 55.8],
    [82, 61.8],
    [72, 70],
    [65.4, 82],
    [62, 94.6, 'c'],
  ]),
  ...blob('rear-delts', rearDelt),
  ...blob('side-delts', sideDelt),
  ...blob('upper-back', [
    [89, 60.6],
    [83, 63.2],
    [73.4, 71],
    [67.2, 82.4],
    [65, 94.4, 'c'],
    [70.6, 93.4],
    [80, 89.2],
    [88.8, 84.2],
    [90, 73],
  ]),
  ...blob('lats', [
    [87.2, 87.4, 'c'],
    [80, 92.8],
    [72.4, 98.6],
    [71.8, 108],
    [72, 118],
    [78, 117],
    [84, 113.8],
    [92, 110],
    [90.4, 100],
  ]),
  ...blob('lower-back', [
    [61.8, 100.4],
    [66, 99.6],
    [70, 101.6],
    [70.4, 118],
    [69, 130],
    [64, 137],
    [61.8, 137],
  ]),
  ...blob('obliques', [
    [73.4, 121],
    [80, 118.2],
    [88, 114.6],
    [92, 113.4],
    [92, 134],
    [86, 136.4],
    [79, 134],
    [74, 129],
  ]),
  ...blob('triceps', upperArm),
  ...blob('forearms', forearm),
  ...blob('abductors', [
    [74, 142.4],
    [80, 139.8],
    [86, 138.8],
    [93, 140],
    [93, 157],
    [88.6, 157],
    [84.4, 152.4],
    [79, 147.8],
  ]),
  ...blob('glutes', [
    [61.8, 146],
    [68, 142.6],
    [76.5, 145.5],
    [82, 152],
    [84, 160],
    [80, 167],
    [72, 169.5],
    [64, 168],
    [61.8, 160],
  ]),
  ...blob('adductors', [
    [59, 171, 'c'],
    [68.4, 171.6],
    [68.6, 181],
    [67.2, 190],
    [59, 191, 'c'],
  ]),
  ...blob('hamstrings', [
    [70.4, 172.6],
    [75.8, 171.8],
    [76.2, 180],
    [75, 188],
    [72.8, 194.6],
    [70.6, 189],
    [70, 180],
  ]),
  ...blob('hamstrings', [
    [77.8, 172],
    [86, 172.6],
    [92, 176],
    [92, 186],
    [86, 192],
    [80.4, 196],
    [77.8, 193],
    [77.4, 182],
  ]),
  ...blob('calves', [
    [65, 204],
    [70.8, 202.6],
    [72, 214],
    [71, 228],
    [69, 236],
    [66.6, 230],
    [65, 218],
  ]),
  ...blob('calves', [
    [74, 203],
    [80, 204],
    [86, 208],
    [86, 220],
    [80, 232],
    [74.6, 236],
    [72.8, 226],
    [72.6, 212],
  ]),
];

const FRONT_DETAILS = [
  'M68.4 197.5a4 4.8 0 1 0 8 0a4 4.8 0 1 0 -8 0Z',
  'M43.6 197.5a4 4.8 0 1 0 8 0a4 4.8 0 1 0 -8 0Z',
];
const BACK_DETAILS = ['M60 40V138'];

/* Component --------------------------------------------------------------------------------- */

type MuscleMapProps = {
  primary: readonly MuscleId[];
  secondary: readonly MuscleId[];
};

type BodyViewProps = {
  regions: readonly Region[];
  details: readonly string[];
  stateOf: (muscle: MuscleId) => MuscleState;
  hatchId: string;
  clipId: string;
  withDefs: boolean;
};

function BodyView({ regions, details, stateOf, hatchId, clipId, withDefs }: BodyViewProps) {
  return (
    <svg className="muscle-map__svg" viewBox="0 0 120 260" aria-hidden="true" focusable="false">
      {withDefs && (
        <defs>
          <clipPath id={clipId}>
            <path d={BODY_PATH} />
          </clipPath>
          <pattern
            id={hatchId}
            width="4"
            height="4"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect className="muscle-map__hatch-bg" width="4" height="4" />
            <line
              className="muscle-map__hatch-line"
              x1="0"
              y1="0"
              x2="0"
              y2="4"
              strokeWidth="1.4"
            />
          </pattern>
        </defs>
      )}
      <path className="muscle-map__body" d={BODY_PATH} />
      <g clipPath={`url(#${clipId})`}>
        {regions.map(({ muscle, d }, index) => {
          const state = stateOf(muscle);
          return (
            <path
              key={`${muscle}-${index}`}
              className="muscle"
              data-muscle={muscle}
              data-state={state}
              fill={state === 'secondary' ? `url(#${hatchId})` : undefined}
              d={d}
            />
          );
        })}
      </g>
      <path className="muscle-map__outline" d={BODY_PATH} />
      <path className="muscle-map__body muscle-map__head" d={HEAD_PATH} />
      {details.map((d) => (
        <path key={d} className="muscle-map__detail" d={d} />
      ))}
    </svg>
  );
}

const LEGEND: readonly { state: MuscleState; label: string }[] = [
  { state: 'primary', label: 'שריר עיקרי' },
  { state: 'secondary', label: 'שריר משני' },
  { state: 'none', label: 'לא מעורב' },
];

/**
 * Front and back view of a simplified figure with the trained muscles highlighted. The drawings
 * are decorative duplicates of the two text lists below them, so they are hidden from assistive
 * technology.
 */
export function MuscleMap({ primary, secondary }: MuscleMapProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const hatchId = `muscle-hatch-${uid}`;
  const clipId = `muscle-clip-${uid}`;
  const stateOf = (muscle: MuscleId): MuscleState =>
    primary.includes(muscle) ? 'primary' : secondary.includes(muscle) ? 'secondary' : 'none';
  const shared = { stateOf, hatchId, clipId };

  return (
    <figure className="muscle-map">
      <div className="muscle-map__views">
        <div className="muscle-map__view">
          <BodyView regions={FRONT} details={FRONT_DETAILS} withDefs {...shared} />
          <p className="muscle-map__caption">מלפנים</p>
        </div>
        <div className="muscle-map__view">
          <BodyView regions={BACK} details={BACK_DETAILS} withDefs={false} {...shared} />
          <p className="muscle-map__caption">מאחור</p>
        </div>
      </div>
      <ul className="muscle-map__legend">
        {LEGEND.map(({ state, label }) => (
          <li key={state} className="muscle-map__legend-item">
            <svg
              className="muscle-map__swatch"
              viewBox="0 0 19 11"
              aria-hidden="true"
              focusable="false"
            >
              <rect
                className="muscle-map__swatch-fill"
                data-state={state}
                fill={state === 'secondary' ? `url(#${hatchId})` : undefined}
                x="0.5"
                y="0.5"
                width="18"
                height="10"
                rx="2"
              />
            </svg>
            {label}
          </li>
        ))}
      </ul>
      {primary.length > 0 && (
        <p className="muscle-map__list">
          <span className="muscle-map__list-label">שרירים עיקריים:</span> {formatMuscles(primary)}
        </p>
      )}
      {secondary.length > 0 && (
        <p className="muscle-map__list">
          <span className="muscle-map__list-label">שרירים משניים:</span> {formatMuscles(secondary)}
        </p>
      )}
      <figcaption className="muscle-map__note">איור מפושט ללימוד בלבד</figcaption>
    </figure>
  );
}
