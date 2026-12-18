import { decodeSlug, decodeUuid } from './common.ts';
import { array, nullable, number, object, string, type Infer } from './decode.ts';
import type { WorkoutDay, WorkoutProgram } from './program.ts';
import type { ActiveWorkout } from './session.ts';

/**
 * What a running workout needs from its program besides what the workout itself records: the rest
 * advice of each group and the program's notes of each exercise. It is copied when the workout
 * starts and stored with the draft, so that editing or switching programs, or a conflict between
 * two versions of a program, can never change a workout that is already running.
 *
 * It is not part of the completed workout, whose schema is unchanged.
 */
export const decodeWorkoutPlan = object({
  /** The exact personal revision the workout started from; null for a built-in template. */
  revisionId: nullable(decodeUuid),
  groups: array(
    object({
      id: decodeSlug,
      rest: nullable(
        object({
          minSeconds: number({ min: 0, max: 900, integer: true }),
          maxSeconds: number({ min: 0, max: 900, integer: true }),
        }),
      ),
      exercises: array(
        object({ slotId: decodeSlug, notes: array(string({ maxLength: 500 }), { maxLength: 6 }) }),
      ),
    }),
    { maxLength: 50 },
  ),
});

export type WorkoutPlan = Infer<typeof decodeWorkoutPlan>;

export function planOf(day: WorkoutDay, revisionId: string | null): WorkoutPlan {
  return {
    revisionId,
    groups: day.groups.map((group) => ({
      id: group.id,
      rest: group.rest,
      exercises: group.exercises.map(({ slotId, notes }) => ({ slotId, notes })),
    })),
  };
}

/**
 * The plan of a workout stored before plans existed. Only the built-in program of that time can be
 * recognised with certainty (same id and version); anything else simply has no hints.
 */
export function legacyPlanOf(
  workout: Pick<ActiveWorkout, 'program' | 'day'>,
  builtIns: readonly WorkoutProgram[],
): WorkoutPlan | null {
  const program = builtIns.find(
    ({ id, version }) => id === workout.program.id && version === workout.program.version,
  );
  const day = program?.days.find(({ id }) => id === workout.day.id);
  return day ? planOf(day, null) : null;
}
