import type { Weight } from './common.ts';
import type { ExerciseCatalog } from './exercise.ts';
import { localDateOf } from './identity.ts';
import type { WorkoutDay, WorkoutProgram } from './program.ts';
import {
  decodeSession,
  SESSION_SCHEMA_VERSION,
  type ActiveWorkout,
  type DraftExercise,
  type ExercisePerformance,
  type SetPerformance,
  type WorkoutSession,
} from './session.ts';

// Pure rules of an in-progress workout. Every function returns a new workout and never mutates.

type StartOptions = {
  id: string;
  program: WorkoutProgram;
  day: WorkoutDay;
  catalog: ExerciseCatalog;
  now: number;
  timeZone: string;
  /** Last meaningful weight per exercise id. */
  suggestedWeights: ReadonlyMap<string, Weight>;
};

export function startWorkout(options: StartOptions): ActiveWorkout {
  const { id, program, day, catalog, now, timeZone, suggestedWeights } = options;
  return {
    schemaVersion: SESSION_SCHEMA_VERSION,
    id,
    program: { id: program.id, version: program.version, name: program.name },
    day: { id: day.id, label: day.label, title: day.title },
    startedAt: new Date(now).toISOString(),
    localDate: localDateOf(now, timeZone),
    timeZone,
    groups: day.groups.map((group) => ({
      id: group.id,
      kind: group.kind,
      exercises: group.exercises.map((planned) => {
        const exercise = catalog.get(planned.exerciseId);
        if (!exercise) throw new Error(`Unknown exercise "${planned.exerciseId}".`);
        return {
          slotId: planned.slotId,
          exerciseId: planned.exerciseId,
          name: exercise.name,
          optional: planned.optional,
          perSide: planned.perSide,
          skipped: false,
          weight: null,
          suggestedWeight: suggestedWeights.get(planned.exerciseId) ?? null,
          sets: planned.sets.map((set) => ({
            id: set.id,
            target: set.target,
            optional: set.optional,
            drop: set.drop,
            completed: false,
            weightOverride: null,
            actualReps: null,
            actualSeconds: null,
            dropWeight: null,
            dropReps: null,
          })),
        };
      }),
    })),
  };
}

function updateExercise(
  workout: ActiveWorkout,
  slotId: string,
  update: (exercise: DraftExercise) => DraftExercise,
): ActiveWorkout {
  return {
    ...workout,
    groups: workout.groups.map((group) => ({
      ...group,
      exercises: group.exercises.map((exercise) =>
        exercise.slotId === slotId ? update(exercise) : exercise,
      ),
    })),
  };
}

const hasCompletedSet = (exercise: { sets: SetPerformance[] }) =>
  exercise.sets.some((set) => set.completed);

/**
 * The weight currently in use. A suggestion becomes the actual record only once the user has
 * completed a set with it on screen; until then it is just a starting value.
 */
export function workingWeight(exercise: DraftExercise): {
  weight: Weight | null;
  source: 'recorded' | 'suggested' | 'none';
} {
  if (exercise.weight) return { weight: exercise.weight, source: 'recorded' };
  if (!exercise.suggestedWeight) return { weight: null, source: 'none' };
  return {
    weight: exercise.suggestedWeight,
    source: hasCompletedSet(exercise) ? 'recorded' : 'suggested',
  };
}

/** Sets the exercise weight. `null` means "do not record a weight" and drops the suggestion too. */
export const setExerciseWeight = (
  workout: ActiveWorkout,
  slotId: string,
  weight: Weight | null,
): ActiveWorkout =>
  updateExercise(workout, slotId, (exercise) => ({
    ...exercise,
    weight,
    suggestedWeight: weight === null ? null : exercise.suggestedWeight,
  }));

export type SetDetails = Partial<
  Pick<
    SetPerformance,
    'weightOverride' | 'actualReps' | 'actualSeconds' | 'dropWeight' | 'dropReps'
  >
>;

const updateSet = (
  workout: ActiveWorkout,
  slotId: string,
  setId: string,
  update: (set: SetPerformance) => SetPerformance,
): ActiveWorkout =>
  updateExercise(workout, slotId, (exercise) =>
    exercise.skipped
      ? exercise
      : {
          ...exercise,
          sets: exercise.sets.map((set) => (set.id === setId ? update(set) : set)),
        },
  );

export const toggleSet = (workout: ActiveWorkout, slotId: string, setId: string): ActiveWorkout =>
  updateSet(workout, slotId, setId, (set) => ({ ...set, completed: !set.completed }));

/** Records details of one set. Entering a performed amount also marks the set as completed. */
export const recordSetDetails = (
  workout: ActiveWorkout,
  slotId: string,
  setId: string,
  details: SetDetails,
): ActiveWorkout =>
  updateSet(workout, slotId, setId, (set) => {
    const performed =
      (details.actualReps ?? null) !== null || (details.actualSeconds ?? null) !== null;
    return { ...set, ...details, completed: set.completed || performed };
  });

/** Only optional exercises without completed sets can be skipped. */
export const canSkip = (exercise: ExercisePerformance): boolean =>
  exercise.optional && !hasCompletedSet(exercise);

export const setSkipped = (
  workout: ActiveWorkout,
  slotId: string,
  skipped: boolean,
): ActiveWorkout =>
  updateExercise(workout, slotId, (exercise) =>
    skipped && !canSkip(exercise) ? exercise : { ...exercise, skipped },
  );

export type Progress = {
  requiredDone: number;
  requiredTotal: number;
  /** Completed optional sets and completed sets of optional exercises. */
  optionalDone: number;
};

type WithGroups = { groups: { exercises: ExercisePerformance[] }[] };

/** Optional work never counts as required, whether the set or its whole exercise is optional. */
export function workoutProgress(workout: WithGroups): Progress {
  const progress: Progress = { requiredDone: 0, requiredTotal: 0, optionalDone: 0 };
  for (const exercise of workout.groups.flatMap((group) => group.exercises)) {
    for (const set of exercise.sets) {
      const optional = exercise.optional || set.optional;
      if (!optional) progress.requiredTotal += 1;
      if (set.completed) progress[optional ? 'optionalDone' : 'requiredDone'] += 1;
    }
  }
  return progress;
}

/** Freezes the workout into an immutable session. The id stays the same on every attempt. */
export function completeWorkout(workout: ActiveWorkout, now: number): WorkoutSession {
  const startedAt = Date.parse(workout.startedAt);
  return decodeSession({
    ...workout,
    // A device clock that moved backwards must not produce an invalid record.
    completedAt: new Date(Math.max(now, startedAt)).toISOString(),
    groups: workout.groups.map((group) => ({
      ...group,
      exercises: group.exercises.map(({ suggestedWeight, ...exercise }) => {
        const working = workingWeight({ ...exercise, suggestedWeight });
        return { ...exercise, weight: working.source === 'recorded' ? working.weight : null };
      }),
    })),
  });
}
