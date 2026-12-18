import { describe, expect, it } from 'vitest';
import { createExerciseCatalog } from '../domain/exercise.ts';
import { createProgram, type PlannedExercise } from '../domain/program.ts';
import { abcProgramSource } from './abcProgram.ts';
import abcGolden from './golden/abcProgram.json';
import originalExercises from './golden/originalExercises.json';
import { exerciseSource } from './exercises.ts';
import { abcProgram, exerciseCatalog } from './library.ts';

/** Compact text form of a prescription, so that the expectations read like the source program. */
function describeSlot(exercise: PlannedExercise): string {
  const required = exercise.sets.filter((set) => !set.optional).length;
  const target = exercise.sets[0]?.target;
  const amount =
    target?.kind === 'reps'
      ? target.min === target.max
        ? `${target.min}`
        : `${target.min}-${target.max}`
      : target?.kind === 'duration'
        ? `${target.seconds}s`
        : 'quality';
  const sets = exercise.sets.length > required ? `${required}-${exercise.sets.length}` : required;
  return [
    exercise.exerciseId,
    `${sets}x${amount}`,
    exercise.perSide === 'none' ? '' : `per ${exercise.perSide}`,
    exercise.sets.some((set) => set.drop) ? 'drop' : '',
    exercise.optional ? 'optional' : '',
  ]
    .filter(Boolean)
    .join(' ');
}

describe('ABC program', () => {
  // Transcribed by hand from the reference page, independently of the program source file.
  it.each([
    [
      'a',
      [
        ['single', 'machine-chest-press 3-4x8-12'],
        ['superset', 'incline-machine-chest-press 3x10-12', 'dumbbell-lateral-raise 3x10-12'],
        ['single', 'pec-deck-fly 3x12-15'],
        ['drop-set', 'cable-rope-triceps-pushdown 3x10-12 drop'],
      ],
      5,
    ],
    [
      'b',
      [
        ['single', 'pull-up-or-lat-pulldown 3-4xquality'],
        ['superset', 'seated-cable-row 3x10-12', 'one-arm-dumbbell-rear-delt-row 3x10-12 per side'],
        ['superset', 'straight-arm-cable-pulldown 3x10-12', 'standing-cable-biceps-curl 3x10-12'],
        ['superset', 'dumbbell-hammer-curl 3x12-15', 'weighted-crunch 3x12-15'],
      ],
      7,
    ],
    [
      'c',
      [
        ['single', 'dumbbell-forward-lunge 3x10-12 per leg'],
        ['superset', 'seated-leg-extension 3-4x12-15', 'seated-leg-curl 3-4x12-15'],
        ['superset', 'hip-adduction-machine 3x15', 'hip-abduction-machine 3x15'],
        ['superset', 'standing-calf-raise 3x15-20', 'forearm-plank 3x45s optional'],
        ['single', 'dumbbell-romanian-deadlift 3x10-12 optional'],
      ],
      8,
    ],
  ])('day %s matches the reference program', (dayId, groups, exerciseCount) => {
    const day = abcProgram.days.find((candidate) => candidate.id === dayId);
    expect(day?.groups.map((group) => [group.kind, ...group.exercises.map(describeSlot)])).toEqual(
      groups,
    );
    expect(day?.groups.flatMap((group) => group.exercises)).toHaveLength(exerciseCount);
  });

  it('has days A, B and C in order', () => {
    expect(abcProgram.days.map((day) => day.label)).toEqual(['A', 'B', 'C']);
  });

  it('puts the drop on the last set only', () => {
    const pushdown = abcProgram.days
      .flatMap((day) => day.groups.flatMap((group) => group.exercises))
      .find((exercise) => exercise.exerciseId === 'cable-rope-triceps-pushdown');
    expect(pushdown?.sets.map((set) => set.drop)).toEqual([false, false, true]);
  });

  it('expresses optionality as data, not as text in names', () => {
    for (const exercise of exerciseCatalog.values()) expect(exercise.name.he).not.toContain('רשות');
  });

  it('uses exactly the twenty exercises of the first release', () => {
    const used = new Set(
      abcProgram.days.flatMap((day) =>
        day.groups.flatMap((group) => group.exercises.map((exercise) => exercise.exerciseId)),
      ),
    );
    expect([...used].sort()).toEqual(originalExercises.map(({ id }) => id).sort());
  });

  it('is byte for byte the program of the first release', () => {
    // The golden file was written from the released source. Any change to the content of the
    // program must be a new program version, never an edit of this one.
    expect(abcProgramSource).toEqual(abcGolden);
    expect(JSON.parse(JSON.stringify(abcProgram))).toEqual(abcGolden);
    expect(abcProgram.version).toBe(1);
  });
});

describe('content validation', () => {
  const clone = () => structuredClone(abcProgramSource);

  it('rejects a reference to an unknown exercise', () => {
    const program = clone();
    const slot = program.days[0]?.groups[0]?.exercises[0];
    if (slot) slot.exerciseId = 'does-not-exist';
    expect(() => createProgram(program, exerciseCatalog)).toThrow('unknown exercise');
  });

  it('rejects duplicate slots, unknown properties and unsupported schema versions', () => {
    const duplicate = clone();
    const group = duplicate.days[0]?.groups[1];
    if (group?.exercises[0] && group.exercises[1]) group.exercises[1] = group.exercises[0];
    expect(() => createProgram(duplicate, exerciseCatalog)).toThrow('duplicate slot ids');

    expect(() => createProgram({ ...clone(), extra: 1 }, exerciseCatalog)).toThrow('unknown');
    expect(() => createProgram({ ...clone(), schemaVersion: 2 }, exerciseCatalog)).toThrow(
      'schemaVersion',
    );
  });

  it('rejects a superset with a single exercise', () => {
    const program = clone();
    program.days[0]?.groups[1]?.exercises.pop();
    expect(() => createProgram(program, exerciseCatalog)).toThrow('does not fit its kind');
  });

  it('rejects duplicate exercise ids and remote image URLs', () => {
    expect(() => createExerciseCatalog([exerciseSource[0], exerciseSource[0]])).toThrow(
      'duplicate exercise id',
    );
    const remote = {
      ...exerciseSource[0],
      media: { frames: [{ file: 'https://example.com/a.svg', alt: 'x' }], caveat: null },
    };
    expect(() => createExerciseCatalog([remote])).toThrow('invalid format');
  });
});
