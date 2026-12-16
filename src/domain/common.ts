import { number, object, refine, string, variant, type Infer } from './decode.ts';

/** Stable, human-readable identifier such as `machine-chest-press`. Never derived from position. */
export const decodeSlug = string({ pattern: /^[a-z0-9]+(-[a-z0-9]+)*$/, maxLength: 80 });

export const decodeUuid = string({
  pattern: /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
});

export const decodeLocalizedName = object({
  he: string({ maxLength: 200 }),
  en: string({ maxLength: 200 }),
});
export type LocalizedName = Infer<typeof decodeLocalizedName>;

/** UTC timestamp exactly as produced by `Date.prototype.toISOString`. */
export const decodeUtcTimestamp = refine(
  string({ pattern: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/ }),
  (value) => {
    const time = Date.parse(value);
    return Number.isNaN(time) || new Date(time).toISOString() !== value ? 'is not a date' : null;
  },
);

/** Calendar date `YYYY-MM-DD` in the user's own time zone. */
export const decodeLocalDate = refine(string({ pattern: /^\d{4}-\d{2}-\d{2}$/ }), (value) => {
  const time = Date.parse(`${value}T00:00:00.000Z`);
  return Number.isNaN(time) || !new Date(time).toISOString().startsWith(value)
    ? 'is not a date'
    : null;
});

const decodeKind = <const K extends string>(kind: K) =>
  refine(string(), (value) => (value === kind ? null : 'is not the expected kind')) as (
    value: unknown,
    path?: string,
  ) => K;

/** What a set asks for. `quality-reps` means "as many good repetitions as possible". */
export const decodeSetTarget = variant({
  reps: refine(
    object({
      kind: decodeKind('reps'),
      min: number({ min: 1, max: 1000, integer: true }),
      max: number({ min: 1, max: 1000, integer: true }),
    }),
    (target) => (target.min <= target.max ? null : 'has min above max'),
  ),
  'quality-reps': object({ kind: decodeKind('quality-reps') }),
  duration: object({
    kind: decodeKind('duration'),
    seconds: number({ min: 1, max: 3600, integer: true }),
  }),
});
export type SetTarget = Infer<typeof decodeSetTarget>;

export const MAX_WEIGHT_KG = 1000;

/**
 * A recorded load. "Not recorded" is always `null`, never zero: `bodyweight` is the explicit
 * statement that no weight was added.
 */
export const decodeWeight = variant({
  external: object({
    kind: decodeKind('external'),
    kg: refine(number({ min: 0, max: MAX_WEIGHT_KG }), (kg) =>
      kg > 0 ? null : 'must be above zero',
    ),
  }),
  bodyweight: object({ kind: decodeKind('bodyweight') }),
});
export type Weight = Infer<typeof decodeWeight>;

export type PerSide = 'none' | 'side' | 'leg';
export type GroupKind = 'single' | 'superset' | 'drop-set';
