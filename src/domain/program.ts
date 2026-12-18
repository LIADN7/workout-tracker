import { decodeLocalizedName, decodeSetTarget, decodeSlug } from './common.ts';
import {
  array,
  boolean,
  DecodeError,
  findDuplicate,
  literal,
  nullable,
  number,
  object,
  refine,
  string,
  type Infer,
} from './decode.ts';
import type { ExerciseCatalog } from './exercise.ts';

export const PROGRAM_SCHEMA_VERSION = 1;

/**
 * A group holds one exercise, or two or three that are done one after the other (a superset). The
 * schema always allowed more; three is the limit the app offers and accepts, and no stored program
 * has more than two.
 */
export const MAX_GROUP_EXERCISES = 3;

const decodeSetPrescription = object({
  /** Unique within its exercise slot. */
  id: decodeSlug,
  target: decodeSetTarget,
  /** Optional sets are offered but never count towards required progress. */
  optional: boolean,
  /** After this set, reduce the weight immediately and continue. */
  drop: boolean,
});

const decodePlannedExercise = object({
  /** Identifies this position in the program; unique within the day. */
  slotId: decodeSlug,
  exerciseId: decodeSlug,
  optional: boolean,
  perSide: literal('none', 'side', 'leg'),
  /** Hebrew instructions that belong to this program rather than to the exercise in general. */
  notes: array(string({ maxLength: 500 }), { maxLength: 6 }),
  sets: refine(array(decodeSetPrescription, { minLength: 1, maxLength: 20 }), (sets) =>
    findDuplicate(sets.map((set) => set.id)) === null ? null : 'has duplicate set ids',
  ),
});

const decodeExerciseGroup = refine(
  object({
    id: decodeSlug,
    kind: literal('single', 'superset', 'drop-set'),
    /** Recommended rest after the group, only where the source program states one. */
    rest: nullable(
      object({
        minSeconds: number({ min: 0, max: 900, integer: true }),
        maxSeconds: number({ min: 0, max: 900, integer: true }),
      }),
    ),
    exercises: array(decodePlannedExercise, { minLength: 1, maxLength: MAX_GROUP_EXERCISES }),
  }),
  (group) =>
    (group.kind === 'superset') === group.exercises.length > 1
      ? null
      : 'has an exercise count that does not fit its kind',
);

const decodeWorkoutDay = refine(
  object({
    id: decodeSlug,
    /** Single-letter label shown to the user, e.g. `A`. */
    label: string({ maxLength: 3 }),
    title: string({ maxLength: 100 }),
    /** What the day trains, in a few words. May be empty in a personal program. */
    focus: string({ maxLength: 200, allowEmpty: true }),
    guidance: array(string({ maxLength: 500 })),
    /** Empty only while a personal program is being edited: `createProgram` and revisions reject it. */
    groups: array(decodeExerciseGroup),
  }),
  (day) => {
    const slots = day.groups.flatMap((group) => group.exercises.map((exercise) => exercise.slotId));
    if (findDuplicate(slots) !== null) return 'has duplicate slot ids';
    if (findDuplicate(day.groups.map((group) => group.id)) !== null) {
      return 'has duplicate group ids';
    }
    return null;
  },
);

export const decodeWorkoutProgram = object({
  schemaVersion: literal(PROGRAM_SCHEMA_VERSION),
  id: decodeSlug,
  /** Increase whenever the content of the program changes. Stored with every workout. */
  version: number({ min: 1, max: 100000, integer: true }),
  name: decodeLocalizedName,
  guidance: array(string({ maxLength: 500 })),
  days: refine(array(decodeWorkoutDay, { minLength: 1 }), (days) =>
    findDuplicate(days.map((day) => day.id)) === null ? null : 'has duplicate day ids',
  ),
});

export type SetPrescription = Infer<typeof decodeSetPrescription>;
export type PlannedExercise = Infer<typeof decodePlannedExercise>;
export type ExerciseGroup = Infer<typeof decodeExerciseGroup>;
export type WorkoutDay = Infer<typeof decodeWorkoutDay>;
export type WorkoutProgram = Infer<typeof decodeWorkoutProgram>;

/** Validates a program and checks that every exercise it references exists in the catalog. */
export function createProgram(source: unknown, catalog: ExerciseCatalog): WorkoutProgram {
  const program = decodeWorkoutProgram(source, 'program');
  for (const day of program.days) {
    if (day.groups.length === 0) {
      throw new DecodeError(`program.${day.id}`, 'has no exercises');
    }
    for (const { slotId, exerciseId } of day.groups.flatMap((group) => group.exercises)) {
      if (!catalog.has(exerciseId)) {
        throw new DecodeError(
          `program.${day.id}.${slotId}`,
          `references unknown exercise "${exerciseId}"`,
        );
      }
    }
  }
  return program;
}

export const findDay = (program: WorkoutProgram, dayId: string): WorkoutDay | null =>
  program.days.find((day) => day.id === dayId) ?? null;
