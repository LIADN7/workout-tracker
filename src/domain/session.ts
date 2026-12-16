import {
  decodeLocalDate,
  decodeLocalizedName,
  decodeSetTarget,
  decodeSlug,
  decodeUtcTimestamp,
  decodeUuid,
  decodeWeight,
  type Weight,
} from './common.ts';
import {
  array,
  boolean,
  DecodeError,
  findDuplicate,
  isRecord,
  literal,
  nullable,
  number,
  object,
  refine,
  string,
  type Infer,
} from './decode.ts';

export const SESSION_SCHEMA_VERSION = 1;

const decodeReps = number({ min: 0, max: 1000, integer: true });

/**
 * One set: a snapshot of what was planned plus what was actually recorded. `null` always means
 * "not recorded". Completing a set does not imply any particular number of repetitions.
 */
const decodeSetPerformance = object({
  id: decodeSlug,
  target: decodeSetTarget,
  optional: boolean,
  drop: boolean,
  completed: boolean,
  /** Differs from the exercise weight only when the user overrode it for this set. */
  weightOverride: nullable(decodeWeight),
  actualReps: nullable(decodeReps),
  actualSeconds: nullable(number({ min: 0, max: 86400, integer: true })),
  /** Optional details of the reduced-weight continuation of a drop set. */
  dropWeight: nullable(decodeWeight),
  dropReps: nullable(decodeReps),
});

const exercisePerformanceShape = {
  slotId: decodeSlug,
  exerciseId: decodeSlug,
  name: decodeLocalizedName,
  optional: boolean,
  perSide: literal('none', 'side', 'leg'),
  skipped: boolean,
  /** Weight used for every set without an override. */
  weight: nullable(decodeWeight),
  sets: refine(array(decodeSetPerformance, { minLength: 1, maxLength: 20 }), (sets) =>
    findDuplicate(sets.map((set) => set.id)) === null ? null : 'has duplicate set ids',
  ),
};

const skipRule = (exercise: { skipped: boolean; optional: boolean; sets: SetPerformance[] }) =>
  exercise.skipped && (!exercise.optional || exercise.sets.some((set) => set.completed))
    ? 'cannot be skipped'
    : null;

const decodeExercisePerformance = refine(object(exercisePerformanceShape), skipRule);

const decodeDraftExercise = refine(
  object({
    ...exercisePerformanceShape,
    /** Weight from a previous workout. Shown as a starting value, not yet a record. */
    suggestedWeight: nullable(decodeWeight),
  }),
  skipRule,
);

const groupShape = { id: decodeSlug, kind: literal('single', 'superset', 'drop-set') };
const uniqueSlots = (value: { groups: { exercises: { slotId: string }[] }[] }) =>
  findDuplicate(value.groups.flatMap((group) => group.exercises.map((item) => item.slotId))) ===
  null
    ? null
    : 'has duplicate slot ids';

/** Enough context to read the workout even if its program or exercises change or disappear. */
const contextShape = {
  schemaVersion: literal(SESSION_SCHEMA_VERSION),
  id: decodeUuid,
  program: object({
    id: decodeSlug,
    version: number({ min: 1, max: 100000, integer: true }),
    name: decodeLocalizedName,
  }),
  day: object({
    id: decodeSlug,
    label: string({ maxLength: 3 }),
    title: string({ maxLength: 100 }),
  }),
  startedAt: decodeUtcTimestamp,
  /** Calendar date at the start, in `timeZone`. Fixed for the lifetime of the workout. */
  localDate: decodeLocalDate,
  timeZone: string({ maxLength: 64 }),
};

/** An in-progress workout. Lives only on this device. */
export const decodeActiveWorkout = refine(
  object({
    ...contextShape,
    groups: array(
      object({ ...groupShape, exercises: array(decodeDraftExercise, { minLength: 1 }) }),
      { minLength: 1, maxLength: 50 },
    ),
  }),
  uniqueSlots,
);

const decodeSessionV1 = refine(
  object({
    ...contextShape,
    completedAt: decodeUtcTimestamp,
    groups: array(
      object({ ...groupShape, exercises: array(decodeExercisePerformance, { minLength: 1 }) }),
      { minLength: 1, maxLength: 50 },
    ),
  }),
  (session) =>
    session.completedAt < session.startedAt ? 'completes before it starts' : uniqueSlots(session),
);

export type SetPerformance = Infer<typeof decodeSetPerformance>;
export type ExercisePerformance = Infer<typeof decodeExercisePerformance>;
export type DraftExercise = Infer<typeof decodeDraftExercise>;
export type ActiveWorkout = Infer<typeof decodeActiveWorkout>;
/** A completed workout. Immutable: never edited after it is created. */
export type WorkoutSession = Infer<typeof decodeSessionV1>;

/** The record was written by a newer app version; it is valid, just not readable here. */
export class UnsupportedVersionError extends Error {
  constructor() {
    super('Unsupported workout schema version.');
    this.name = 'UnsupportedVersionError';
  }
}

/** Validates an untrusted completed workout. */
export function decodeSession(value: unknown): WorkoutSession {
  const version = isRecord(value) ? value['schemaVersion'] : undefined;
  if (typeof version === 'number' && version > SESSION_SCHEMA_VERSION) {
    throw new UnsupportedVersionError();
  }
  return decodeSessionV1(value, 'session');
}

/** Text form that is equal exactly when two workouts record the same content. */
export const canonicalSession = (session: WorkoutSession): string =>
  JSON.stringify(decodeSession(session));

/** File content stored in the data repository. */
export const serializeSession = (session: WorkoutSession): string =>
  `${JSON.stringify(decodeSession(session), null, 2)}\n`;

export function parseSession(text: string): WorkoutSession {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new DecodeError('session', 'is not valid JSON');
  }
  return decodeSession(value);
}

/**
 * Remote path of a workout. Depends only on immutable fields, so every retry targets the same
 * file regardless of when or in which time zone it happens.
 */
export function sessionPath(session: Pick<WorkoutSession, 'id' | 'localDate'>): string {
  const [year, month] = session.localDate.split('-');
  return `sessions/${year}/${month}/${session.id}.json`;
}

/** The weight that applies to a set: its own override, otherwise the exercise weight. */
export const effectiveWeight = (
  exercise: Pick<ExercisePerformance, 'weight'>,
  set: Pick<SetPerformance, 'weightOverride'>,
): Weight | null => set.weightOverride ?? exercise.weight;

export const newestFirst = (a: WorkoutSession, b: WorkoutSession): number =>
  b.startedAt.localeCompare(a.startedAt) || b.id.localeCompare(a.id);
