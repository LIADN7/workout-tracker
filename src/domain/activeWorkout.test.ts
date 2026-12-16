import { describe, expect, it } from 'vitest';
import { buildDraft, START, testId } from '../test/workouts.ts';
import {
  canSkip,
  completeWorkout,
  recordSetDetails,
  setExerciseWeight,
  setSkipped,
  toggleSet,
  workingWeight,
  workoutProgress,
} from './activeWorkout.ts';
import type { Weight } from './common.ts';
import type { ActiveWorkout } from './session.ts';

const kg = (value: number): Weight => ({ kind: 'external', kg: value });
const exerciseOf = (workout: ActiveWorkout, slotId: string) => {
  const found = workout.groups
    .flatMap((group) => group.exercises)
    .find((exercise) => exercise.slotId === slotId);
  if (!found) throw new Error(`No slot ${slotId}`);
  return found;
};
const completed = (workout: ActiveWorkout, slotId: string) =>
  exerciseOf(workout, slotId).sets.map((set) => set.completed);

describe('starting a workout', () => {
  it('snapshots the program with nothing recorded', () => {
    const draft = buildDraft();
    expect(draft).toMatchObject({
      id: testId(1),
      program: { id: 'abc', version: 1 },
      day: { label: 'A', title: 'דחיפה' },
      startedAt: '2026-03-10T16:00:00.000Z',
      localDate: '2026-03-10',
    });
    for (const exercise of draft.groups.flatMap((group) => group.exercises)) {
      expect(exercise.weight).toBeNull();
      expect(exercise.sets.every((set) => !set.completed && set.actualReps === null)).toBe(true);
    }
  });

  it("uses the calendar date of the user's time zone, not UTC", () => {
    const now = Date.parse('2026-03-31T22:30:00.000Z');
    expect(buildDraft({ now, timeZone: 'Asia/Jerusalem' }).localDate).toBe('2026-04-01');
    expect(buildDraft({ now, timeZone: 'UTC' }).localDate).toBe('2026-03-31');
  });
});

describe('progress', () => {
  it('counts only required sets of required exercises', () => {
    // A: five exercises with three required sets each; the optional fourth chest set is excluded.
    expect(workoutProgress(buildDraft({ day: 'a' })).requiredTotal).toBe(15);
    expect(workoutProgress(buildDraft({ day: 'b' })).requiredTotal).toBe(21);
    // C: plank and Romanian deadlift are optional exercises.
    expect(workoutProgress(buildDraft({ day: 'c' })).requiredTotal).toBe(18);
  });

  it('reports optional work separately', () => {
    let draft = buildDraft({ day: 'c' });
    draft = toggleSet(draft, 'forearm-plank', 'set-1');
    draft = toggleSet(draft, 'seated-leg-curl', 'set-4');
    draft = toggleSet(draft, 'seated-leg-curl', 'set-1');
    expect(workoutProgress(draft)).toEqual({ requiredDone: 1, requiredTotal: 18, optionalDone: 2 });
  });
});

describe('sets', () => {
  it('toggles one set without inventing repetitions', () => {
    const draft = toggleSet(buildDraft(), 'pec-deck-fly', 'set-2');
    expect(completed(draft, 'pec-deck-fly')).toEqual([false, true, false]);
    expect(exerciseOf(draft, 'pec-deck-fly').sets[1]?.actualReps).toBeNull();
    const undone = toggleSet(draft, 'pec-deck-fly', 'set-2');
    expect(completed(undone, 'pec-deck-fly')).toEqual([false, false, false]);
  });

  it('marks a set as completed when a performed amount is entered, but not for a weight', () => {
    const draft = buildDraft();
    const weightOnly = recordSetDetails(draft, 'pec-deck-fly', 'set-1', { weightOverride: kg(30) });
    expect(completed(weightOnly, 'pec-deck-fly')[0]).toBe(false);
    const zeroReps = recordSetDetails(draft, 'pec-deck-fly', 'set-1', { actualReps: 0 });
    expect(completed(zeroReps, 'pec-deck-fly')[0]).toBe(true);
    expect(exerciseOf(zeroReps, 'pec-deck-fly').sets[0]?.actualReps).toBe(0);
  });

  it('does not mutate the previous workout', () => {
    const draft = buildDraft();
    const before = JSON.stringify(draft);
    toggleSet(draft, 'pec-deck-fly', 'set-1');
    setExerciseWeight(draft, 'pec-deck-fly', kg(10));
    expect(JSON.stringify(draft)).toBe(before);
  });
});

describe('skipping', () => {
  const isSkipped = (workout: ActiveWorkout, slotId: string) => exerciseOf(workout, slotId).skipped;

  it('is refused for required exercises', () => {
    const draft = buildDraft({ day: 'c' });
    expect(canSkip(exerciseOf(draft, 'standing-calf-raise'))).toBe(false);
    expect(isSkipped(setSkipped(draft, 'standing-calf-raise', true), 'standing-calf-raise')).toBe(
      false,
    );
  });

  it('blocks set changes until the exercise is restored', () => {
    const skipped = setSkipped(buildDraft({ day: 'c' }), 'forearm-plank', true);
    expect(isSkipped(skipped, 'forearm-plank')).toBe(true);
    expect(completed(toggleSet(skipped, 'forearm-plank', 'set-1'), 'forearm-plank')[0]).toBe(false);
    expect(isSkipped(setSkipped(skipped, 'forearm-plank', false), 'forearm-plank')).toBe(false);
  });

  it('is refused once a set was completed', () => {
    const started = toggleSet(buildDraft({ day: 'c' }), 'forearm-plank', 'set-1');
    expect(isSkipped(setSkipped(started, 'forearm-plank', true), 'forearm-plank')).toBe(false);
  });
});

describe('weights', () => {
  const suggestedWeights = new Map([['pec-deck-fly', kg(40)]]);
  const working = (draft: ActiveWorkout) => workingWeight(exerciseOf(draft, 'pec-deck-fly'));

  it('treats a previous weight as a suggestion until a set is completed with it', () => {
    let draft = buildDraft({ suggestedWeights });
    expect(working(draft)).toEqual({ weight: kg(40), source: 'suggested' });
    draft = toggleSet(draft, 'pec-deck-fly', 'set-1');
    expect(working(draft)).toEqual({ weight: kg(40), source: 'recorded' });
    draft = toggleSet(draft, 'pec-deck-fly', 'set-1');
    expect(working(draft).source).toBe('suggested');
  });

  it('prefers an entered weight and lets the user decline the suggestion', () => {
    const draft = buildDraft({ suggestedWeights });
    expect(working(setExerciseWeight(draft, 'pec-deck-fly', kg(42.5)))).toEqual({
      weight: kg(42.5),
      source: 'recorded',
    });
    expect(working(setExerciseWeight(draft, 'pec-deck-fly', null))).toEqual({
      weight: null,
      source: 'none',
    });
  });
});

describe('completing a workout', () => {
  const suggestedWeights = new Map([
    ['pec-deck-fly', kg(40)],
    ['machine-chest-press', kg(60)],
  ]);

  it('records suggestions only for exercises that were performed', () => {
    const draft = toggleSet(buildDraft({ suggestedWeights }), 'pec-deck-fly', 'set-1');
    const session = completeWorkout(draft, START + 1000);
    const weights = Object.fromEntries(
      session.groups
        .flatMap((group) => group.exercises)
        .map((exercise) => [exercise.slotId, exercise.weight]),
    );
    expect(weights['pec-deck-fly']).toEqual(kg(40));
    expect(weights['machine-chest-press']).toBeNull();
    expect(JSON.stringify(session)).not.toContain('suggestedWeight');
  });

  it('keeps the identity, context and unfinished sets', () => {
    const draft = toggleSet(buildDraft(), 'pec-deck-fly', 'set-1');
    const session = completeWorkout(draft, START + 60_000);
    expect(session).toMatchObject({
      id: draft.id,
      startedAt: draft.startedAt,
      completedAt: '2026-03-10T16:01:00.000Z',
      localDate: '2026-03-10',
    });
    expect(workoutProgress(session)).toEqual(workoutProgress(draft));
  });

  it('never ends before it starts when the device clock moves backwards', () => {
    expect(completeWorkout(buildDraft(), START - 5000).completedAt).toBe(
      new Date(START).toISOString(),
    );
  });
});
