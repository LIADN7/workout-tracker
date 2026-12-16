import { describe, expect, it } from 'vitest';
import { exerciseCatalog } from '../content/library.ts';
import { buildSession, START, testId, type SlotRecords } from '../test/workouts.ts';
import { exerciseProgress, lastWeights, performancesOf } from './performance.ts';
import type { WorkoutSession } from './session.ts';

const DAY = 86_400_000;
const FLY = 'pec-deck-fly';

const onDay = (n: number, slots: SlotRecords, day = 'a') =>
  buildSession({ id: testId(n), now: START + n * DAY, day, slots });
const progressOf = (exerciseId: string, sessions: WorkoutSession[]) =>
  exerciseProgress(sessions, exerciseCatalog).find((item) => item.exerciseId === exerciseId);

function withOverride(session: WorkoutSession, setIndex: number, kg: number): WorkoutSession {
  const copy = structuredClone(session);
  const set = copy.groups
    .flatMap((group) => group.exercises)
    .find((exercise) => exercise.slotId === FLY)?.sets[setIndex];
  if (!set) throw new Error('missing set');
  set.weightOverride = { kind: 'external', kg };
  return copy;
}

describe('previous performance', () => {
  it('finds performances newest first and ignores workouts without completed sets', () => {
    const sessions = [onDay(1, { [FLY]: { kg: 30 } }), onDay(3, {}), onDay(2, { [FLY]: {} })];
    expect(performancesOf(FLY, sessions).map((item) => item.session.id)).toEqual([
      testId(2),
      testId(1),
    ]);
  });

  it('takes the last recorded weight, skipping later workouts without one', () => {
    const sessions = [onDay(1, { [FLY]: { kg: 30 } }), onDay(2, { [FLY]: {} })];
    expect(lastWeights(sessions).get(FLY)).toEqual({ kind: 'external', kg: 30 });
  });

  it('ignores a weight that was entered but never used', () => {
    expect(lastWeights([onDay(1, { [FLY]: { kg: 30, completed: 0 } })]).has(FLY)).toBe(false);
  });

  it('uses per-set weights when there is no exercise weight', () => {
    const session = withOverride(onDay(1, { [FLY]: {} }), 1, 22.5);
    expect(lastWeights([session]).get(FLY)).toEqual({ kind: 'external', kg: 22.5 });
  });
});

describe('last weight with a weight for every set', () => {
  it('follows the sets, not the suggestion that none of them used', () => {
    const allSets = (n: number, kg: number) =>
      [0, 1, 2].reduce(
        (session, index) => withOverride(session, index, kg),
        onDay(n, { [FLY]: { kg: 40 } }),
      );
    expect(lastWeights([allSets(1, 45), allSets(2, 50)]).get(FLY)).toEqual({
      kind: 'external',
      kg: 50,
    });
  });

  it('keeps the exercise weight when only some sets differ', () => {
    const session = withOverride(onDay(1, { [FLY]: { kg: 40 } }), 2, 35);
    expect(lastWeights([session]).get(FLY)).toEqual({ kind: 'external', kg: 40 });
  });
});

describe('comparison', () => {
  const compare = (earlier: SlotRecords, later: SlotRecords, exerciseId = FLY, day = 'a') =>
    progressOf(exerciseId, [onDay(1, earlier, day), onDay(2, later, day)])?.comparison;

  it('reports a weight change', () => {
    expect(compare({ [FLY]: { kg: 40 } }, { [FLY]: { kg: 42.5 } })).toMatchObject({
      kind: 'weight',
      deltaKg: 2.5,
    });
  });

  it('compares repetitions only at the same weight and when all were recorded', () => {
    const earlier = { [FLY]: { kg: 40, reps: [12, 12, 12] } };
    expect(compare(earlier, { [FLY]: { kg: 40, reps: [12, 13, 14] } })).toMatchObject({
      kind: 'reps',
      delta: 3,
    });
    expect(compare(earlier, { [FLY]: { kg: 40, reps: [12, null, 14] } })).toMatchObject({
      kind: 'same-weight',
    });
  });

  it('does not compare repetitions when individual sets used different weights', () => {
    const earlier = onDay(1, { [FLY]: { kg: 40, reps: [12, 12, 12] } });
    const later = withOverride(onDay(2, { [FLY]: { kg: 40, reps: [12, 12, 20] } }), 2, 20);
    expect(progressOf(FLY, [earlier, later])?.comparison).toBeNull();
  });

  it('draws no conclusion from missing weights or unfinished required sets', () => {
    expect(compare({ [FLY]: {} }, { [FLY]: { kg: 40 } })).toBeNull();
    expect(compare({ [FLY]: { kg: 40 } }, { [FLY]: { kg: 50, completed: 1 } })).toBeNull();
  });

  it('never compares exercises whose kilograms are ambiguous', () => {
    const id = 'pull-up-or-lat-pulldown';
    expect(compare({ [id]: { kg: 10 } }, { [id]: { kg: 60 } }, id, 'b')).toBeNull();
  });

  it('has no comparison for a single performance', () => {
    expect(progressOf(FLY, [onDay(1, { [FLY]: { kg: 40 } })])).toMatchObject({
      lastWeight: { kind: 'external', kg: 40 },
      comparison: null,
    });
  });
});
