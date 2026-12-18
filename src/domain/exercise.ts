import { decodeLocalizedName, decodeSlug, type SetTarget } from './common.ts';
import {
  array,
  boolean,
  findDuplicate,
  literal,
  nullable,
  object,
  refine,
  string,
  type Infer,
} from './decode.ts';

/**
 * Muscles the catalog and the body map distinguish. Typed identifiers, never inferred from names.
 * Adding one is additive; removing or renaming one would break stored references and is not done.
 */
export const MUSCLE_IDS = [
  'chest',
  'front-delts',
  'side-delts',
  'rear-delts',
  'traps',
  'upper-back',
  'lats',
  'lower-back',
  'biceps',
  'triceps',
  'forearms',
  'abs',
  'obliques',
  'glutes',
  'quads',
  'hamstrings',
  'adductors',
  'abductors',
  'calves',
] as const;
export type MuscleId = (typeof MUSCLE_IDS)[number];

/** Broad regions used to browse and filter. An exercise belongs to the regions of its primary muscles. */
export const MUSCLE_GROUP_IDS = ['chest', 'back', 'shoulders', 'arms', 'legs', 'core'] as const;
export type MuscleGroupId = (typeof MUSCLE_GROUP_IDS)[number];

export const MUSCLE_GROUP_OF: Readonly<Record<MuscleId, MuscleGroupId>> = {
  chest: 'chest',
  lats: 'back',
  'upper-back': 'back',
  'lower-back': 'back',
  'front-delts': 'shoulders',
  'side-delts': 'shoulders',
  'rear-delts': 'shoulders',
  traps: 'shoulders',
  biceps: 'arms',
  triceps: 'arms',
  forearms: 'arms',
  quads: 'legs',
  hamstrings: 'legs',
  glutes: 'legs',
  adductors: 'legs',
  abductors: 'legs',
  calves: 'legs',
  abs: 'core',
  obliques: 'core',
};

export const EQUIPMENT_IDS = ['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight'] as const;
export type EquipmentId = (typeof EQUIPMENT_IDS)[number];

/**
 * Locally hosted illustrations. `caveat` is shown to the user whenever the picture does not depict
 * the prescribed variation exactly; an exercise without a suitable picture has `media: null`.
 */
const decodeExerciseMedia = object({
  frames: array(
    object({
      /** File below the local `exercises/` directory. Remote URLs are rejected by the pattern. */
      file: string({ pattern: /^[a-z0-9-]+\.(svg|gif)$/ }),
      alt: string({ maxLength: 300 }),
    }),
    { minLength: 1, maxLength: 4 },
  ),
  caveat: nullable(string({ maxLength: 300 })),
});

const decodeMuscle = literal(...MUSCLE_IDS);

const decodeMuscles = refine(
  object({
    primary: array(decodeMuscle, { minLength: 1, maxLength: 6 }),
    secondary: array(decodeMuscle, { maxLength: 6 }),
  }),
  ({ primary, secondary }) => {
    if (findDuplicate([...primary, ...secondary]) !== null) {
      return 'lists a muscle more than once';
    }
    return null;
  },
);

export const decodeExercise = object({
  id: decodeSlug,
  name: decodeLocalizedName,
  /** Short coaching cues in Hebrew. */
  cues: array(string({ maxLength: 500 }), { maxLength: 8 }),
  load: object({
    /** Whether weight is expected, optional next to bodyweight, or normally not used at all. */
    mode: literal('external', 'bodyweight-or-external', 'bodyweight'),
    /**
     * False when the same number of kilograms can mean different things (for example added weight
     * on a pull-up versus the stack of a lat pulldown). Such records are never compared.
     */
    comparable: boolean,
  }),
  media: nullable(decodeExerciseMedia),
  /** Educational classification for browsing and the body map; it never changes how a set is recorded. */
  muscles: decodeMuscles,
  equipment: refine(array(literal(...EQUIPMENT_IDS), { minLength: 1, maxLength: 3 }), (items) =>
    findDuplicate(items) === null ? null : 'lists equipment more than once',
  ),
  /**
   * How a set of this exercise is counted. A held exercise (a plank) is prescribed in seconds, every
   * other one in repetitions, so replacing one by the other cannot keep the old target.
   */
  measure: literal('reps', 'duration'),
});

export type Exercise = Infer<typeof decodeExercise>;

/** Reusable exercise library. Programs reference its entries by id only. */
export type ExerciseCatalog = ReadonlyMap<string, Exercise>;

const decodeExerciseList = refine(array(decodeExercise), (exercises) => {
  const duplicate = findDuplicate(exercises.map((exercise) => exercise.id));
  return duplicate === null ? null : `has a duplicate exercise id "${duplicate}"`;
});

export function createExerciseCatalog(source: unknown): ExerciseCatalog {
  return new Map(
    decodeExerciseList(source, 'exercises').map((exercise) => [exercise.id, exercise]),
  );
}

/** Whether a set target can be prescribed for the exercise: seconds for held ones, else repetitions. */
export const isTargetCompatible = (
  exercise: Pick<Exercise, 'measure'>,
  target: SetTarget,
): boolean => (target.kind === 'duration') === (exercise.measure === 'duration');

/** The muscle regions an exercise mainly trains, in the fixed order of `MUSCLE_GROUP_IDS`. */
export const muscleGroupsOf = (exercise: Pick<Exercise, 'muscles'>): MuscleGroupId[] => {
  const groups = new Set(exercise.muscles.primary.map((muscle) => MUSCLE_GROUP_OF[muscle]));
  return MUSCLE_GROUP_IDS.filter((group) => groups.has(group));
};
