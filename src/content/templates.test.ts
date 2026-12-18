import { describe, expect, it } from 'vitest';
import { createProgram, type PlannedExercise, type WorkoutProgram } from '../domain/program.ts';
import { abcProgramSource } from './abcProgram.ts';
import { builtInPrograms, builtInTemplates, exerciseCatalog } from './library.ts';
import { abProgramSource, fullBodyAbcProgramSource, fullBodyProgramSource } from './templates.ts';

/** Compact text form of a prescription, so that the expectations read like the proposal. */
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
    exercise.optional ? 'optional' : '',
  ]
    .filter(Boolean)
    .join(' ');
}

const describeProgram = (program: WorkoutProgram) =>
  program.days.map((day) => ({
    day: day.label,
    groups: day.groups.map((group) => [group.kind, ...group.exercises.map(describeSlot)]),
  }));

describe('built-in templates', () => {
  it('are four, in a fixed order, with the original ABC first', () => {
    expect(builtInPrograms.map((program) => program.id)).toEqual([
      'abc',
      'ab',
      'full-body',
      'full-body-abc',
    ]);
    expect(builtInTemplates.every(({ summary }) => /[א-ת]/.test(summary))).toBe(true);
  });

  it('have unique ids that cannot be mistaken for personal programs', () => {
    expect(new Set(builtInPrograms.map((program) => program.id)).size).toBe(4);
    for (const program of builtInPrograms) expect(program.id).not.toMatch(/^p-/);
  });

  it('validate against the catalog and start at version 1', () => {
    for (const source of [
      abcProgramSource,
      abProgramSource,
      fullBodyProgramSource,
      fullBodyAbcProgramSource,
    ]) {
      expect(() => createProgram(source, exerciseCatalog)).not.toThrow();
    }
    for (const program of builtInPrograms) expect(program.version).toBe(1);
  });

  it('AB follows the reviewed upper / lower proposal', () => {
    expect(describeProgram(builtInPrograms[1]!)).toEqual([
      {
        day: 'A',
        groups: [
          ['single', 'machine-chest-press 3-4x8-12'],
          ['single', 'pull-up-or-lat-pulldown 3-4xquality'],
          ['superset', 'dumbbell-shoulder-press 3x10-12', 'seated-cable-row 3x10-12'],
          ['single', 'dumbbell-lateral-raise 3x12-15'],
          ['superset', 'cable-rope-triceps-pushdown 3x10-12', 'dumbbell-hammer-curl 3x10-12'],
        ],
      },
      {
        day: 'B',
        groups: [
          ['single', 'dumbbell-squat 3x10-12'],
          ['single', 'dumbbell-romanian-deadlift 3x10-12'],
          ['superset', 'seated-leg-extension 3x12-15', 'seated-leg-curl 3x12-15'],
          ['superset', 'hip-adduction-machine 3x15', 'hip-abduction-machine 3x15'],
          ['superset', 'standing-calf-raise 3x15-20', 'weighted-crunch 3x12-15'],
          ['single', 'forearm-plank 3x45s optional'],
        ],
      },
    ]);
  });

  it('Full Body is one workout: the first of the three-day variation', () => {
    const [single, three] = [builtInPrograms[2]!, builtInPrograms[3]!];
    expect(single.days).toHaveLength(1);
    expect(describeProgram(single)[0]?.groups).toEqual(describeProgram(three)[0]?.groups);
    expect(describeProgram(single)).toEqual([
      {
        day: 'A',
        groups: [
          ['single', 'dumbbell-squat 3x8-12'],
          ['superset', 'machine-chest-press 3x8-12', 'seated-cable-row 3x8-12'],
          ['superset', 'dumbbell-lateral-raise 3x12-15', 'seated-leg-curl 3x12-15'],
          ['superset', 'cable-rope-triceps-pushdown 3x10-12', 'standing-cable-biceps-curl 3x10-12'],
          ['single', 'weighted-crunch 3x12-15'],
        ],
      },
    ]);
  });

  it('Full Body A/B/C has three different full-body workouts', () => {
    const program = builtInPrograms[3]!;
    expect(program.days.map((day) => day.label)).toEqual(['A', 'B', 'C']);
    expect(describeProgram(program).slice(1)).toEqual([
      {
        day: 'B',
        groups: [
          ['single', 'dumbbell-romanian-deadlift 3x8-12'],
          ['superset', 'dumbbell-shoulder-press 3x8-12', 'pull-up-or-lat-pulldown 3xquality'],
          ['superset', 'seated-leg-extension 3x12-15', 'pec-deck-fly 3x12-15'],
          ['single', 'dumbbell-hammer-curl 3x10-12'],
          ['single', 'standing-calf-raise 3x15-20'],
          ['single', 'forearm-plank 3x45s'],
        ],
      },
      {
        day: 'C',
        groups: [
          ['single', 'dumbbell-forward-lunge 3x10-12 per leg'],
          [
            'superset',
            'incline-dumbbell-press 3x8-12',
            'one-arm-dumbbell-rear-delt-row 3x10-12 per side',
          ],
          ['superset', 'hip-adduction-machine 3x15', 'hip-abduction-machine 3x15'],
          ['superset', 'straight-arm-cable-pulldown 3x10-12', 'dumbbell-lateral-raise 3x10-12'],
          ['single', 'weighted-crunch 3x12-15'],
        ],
      },
    ]);
    const workouts = describeProgram(program).map((day) => JSON.stringify(day.groups));
    expect(new Set(workouts).size).toBe(3);
  });

  it('keep the day size reasonable and every day usable', () => {
    for (const program of builtInPrograms) {
      for (const day of program.days) {
        const exercises = day.groups.flatMap((group) => group.exercises);
        // The reviewed proposal aims at eight exercises; AB day B adds an optional ninth, the plank.
        const required = exercises.filter((exercise) => !exercise.optional);
        expect(required.length, `${program.id} ${day.label}`).toBeLessThanOrEqual(8);
        expect(exercises.length, `${program.id} ${day.label}`).toBeGreaterThan(0);
        expect(day.title.length).toBeGreaterThan(0);
      }
    }
  });

  it('never prescribe a schedule or an order of days', () => {
    const text = JSON.stringify(builtInPrograms.slice(1).map((program) => program.guidance));
    expect(text).not.toMatch(/ימים בשבוע|ביום ראשון|ביום שני|חובה/);
  });

  it('use no drop sets, which only the original ABC program prescribes', () => {
    for (const program of builtInPrograms.slice(1)) {
      for (const group of program.days.flatMap((day) => day.groups)) {
        expect(group.kind, program.id).not.toBe('drop-set');
      }
    }
  });
});
