import { decodeLocalizedName, decodeSlug } from './common.ts';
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
});

export type Exercise = Infer<typeof decodeExercise>;
export type ExerciseMedia = Infer<typeof decodeExerciseMedia>;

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
