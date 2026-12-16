import type { Weight } from './common.ts';
import type { ExerciseCatalog } from './exercise.ts';
import {
  effectiveWeight,
  newestFirst,
  type ExercisePerformance,
  type SetPerformance,
  type WorkoutSession,
} from './session.ts';

/** One exercise as performed in one completed workout. */
export type PerformanceRecord = { session: WorkoutSession; exercise: ExercisePerformance };

const completedSets = (exercise: ExercisePerformance): SetPerformance[] =>
  exercise.sets.filter((set) => set.completed);

/** Every workout in which at least one set of the exercise was completed, newest first. */
export function performancesOf(
  exerciseId: string,
  sessions: readonly WorkoutSession[],
): PerformanceRecord[] {
  return [...sessions].sort(newestFirst).flatMap((session) =>
    session.groups
      .flatMap((group) => group.exercises)
      .filter((item) => item.exerciseId === exerciseId && completedSets(item).length > 0)
      .map((exercise) => ({ session, exercise })),
  );
}

/**
 * The exercise weight if a completed set was done with it, otherwise the weight of the last set
 * that has its own. An exercise weight that every set overrides was never lifted.
 */
export function recordedWeight(exercise: ExercisePerformance): Weight | null {
  const performed = completedSets(exercise);
  if (exercise.weight && performed.some((set) => set.weightOverride === null)) {
    return exercise.weight;
  }
  return performed.findLast((set) => set.weightOverride !== null)?.weightOverride ?? null;
}

/** Most recent weight per exercise, ignoring workouts in which no weight was recorded. */
export function lastWeights(sessions: readonly WorkoutSession[]): Map<string, Weight> {
  const weights = new Map<string, Weight>();
  for (const session of [...sessions].sort(newestFirst)) {
    for (const exercise of session.groups.flatMap((group) => group.exercises)) {
      const weight = recordedWeight(exercise);
      if (weight && !weights.has(exercise.exerciseId)) weights.set(exercise.exerciseId, weight);
    }
  }
  return weights;
}

/**
 * Difference between two performances of the same exercise. `amount` is only compared when the
 * weight is unchanged, because more repetitions with less weight is not clearly progress.
 */
export type Comparison =
  | { kind: 'weight'; deltaKg: number; previous: PerformanceRecord }
  | { kind: 'reps' | 'seconds'; delta: number; previous: PerformanceRecord }
  | { kind: 'same-weight'; previous: PerformanceRecord };

type Summary = {
  /** Heaviest completed set; null for pure bodyweight or timed work. */
  topKg: number | null;
  /** Weight of every completed set in order; equal only when the work was loaded identically. */
  loads: string;
  reps: number | null;
  seconds: number | null;
};

const sumIfComplete = (values: (number | null)[]): number | null =>
  values.every((value) => value !== null)
    ? values.reduce<number>((sum, value) => sum + (value ?? 0), 0)
    : null;

/** Null when the record is incomplete or mixes loads that cannot be reduced to one number. */
function summarize(exercise: ExercisePerformance): Summary | null {
  if (exercise.sets.some((set) => !set.optional && !set.completed)) return null;
  const performed = completedSets(exercise);
  const weights = performed.map((set) => effectiveWeight(exercise, set));
  const kilograms = weights.map((weight) => (weight?.kind === 'external' ? weight.kg : null));
  const external = kilograms.filter((kg) => kg !== null);

  const timed = performed.every((set) => set.target.kind === 'duration');
  const unloaded = weights.every((weight) => weight?.kind === 'bodyweight');
  const unloadedTimed = timed && weights.every((weight) => weight?.kind !== 'external');
  if (external.length !== performed.length && !unloaded && !unloadedTimed) return null;

  return {
    topKg: external.length > 0 ? Math.max(...external) : null,
    loads: JSON.stringify(kilograms),
    reps: timed ? null : sumIfComplete(performed.map((set) => set.actualReps)),
    seconds: timed ? sumIfComplete(performed.map((set) => set.actualSeconds)) : null,
  };
}

/** Compares two records, or returns null when the data does not support a fair comparison. */
export function comparePerformances(
  current: PerformanceRecord,
  previous: PerformanceRecord,
): Comparison | null {
  if (current.exercise.perSide !== previous.exercise.perSide) return null;
  const now = summarize(current.exercise);
  const before = summarize(previous.exercise);
  if (!now || !before || (now.topKg === null) !== (before.topKg === null)) return null;

  if (now.topKg !== null && before.topKg !== null && now.topKg !== before.topKg) {
    const deltaKg = Math.round((now.topKg - before.topKg) * 100) / 100;
    return { kind: 'weight', deltaKg, previous };
  }
  if (now.loads !== before.loads) return null;
  if (now.reps !== null && before.reps !== null) {
    return { kind: 'reps', delta: now.reps - before.reps, previous };
  }
  if (now.seconds !== null && before.seconds !== null) {
    return { kind: 'seconds', delta: now.seconds - before.seconds, previous };
  }
  return now.topKg !== null ? { kind: 'same-weight', previous } : null;
}

export type ExerciseProgress = {
  exerciseId: string;
  latest: PerformanceRecord;
  lastWeight: Weight | null;
  comparison: Comparison | null;
};

/** Progress summary for every exercise that appears in the history, most recent first. */
export function exerciseProgress(
  sessions: readonly WorkoutSession[],
  catalog: ExerciseCatalog,
): ExerciseProgress[] {
  const weights = lastWeights(sessions);
  const ids = new Set(
    [...sessions]
      .sort(newestFirst)
      .flatMap((session) => session.groups.flatMap((group) => group.exercises))
      .map((exercise) => exercise.exerciseId),
  );
  return [...ids].flatMap((exerciseId) => {
    const [latest, previous] = performancesOf(exerciseId, sessions);
    if (!latest) return [];
    const comparable = catalog.get(exerciseId)?.load.comparable ?? false;
    return [
      {
        exerciseId,
        latest,
        lastWeight: weights.get(exerciseId) ?? null,
        comparison: comparable && previous ? comparePerformances(latest, previous) : null,
      },
    ];
  });
}
