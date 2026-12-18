import { describe, expect, it } from 'vitest';
import {
  createExerciseCatalog,
  EQUIPMENT_IDS,
  isTargetCompatible,
  MUSCLE_IDS,
  muscleGroupsOf,
} from '../domain/exercise.ts';
import originalExercises from './golden/originalExercises.json';
import { exerciseSource } from './exercises.ts';
import { exerciseCatalog } from './library.ts';

const ORIGINAL_IDS = originalExercises.map((exercise) => exercise.id);

/** The twenty exercises of the first release plus the additions approved for Batch 6. */
const APPROVED_ADDITIONS = [
  'barbell-bench-press',
  'dumbbell-bench-press',
  'incline-dumbbell-press',
  'push-up',
  'dumbbell-fly',
  'cable-crossover',
  'barbell-deadlift',
  'reverse-grip-barbell-row',
  't-bar-row',
  'close-grip-lat-pulldown',
  'back-extension',
  'dumbbell-shoulder-press',
  'barbell-overhead-press',
  'machine-shoulder-press',
  'dumbbell-front-raise',
  'rear-delt-raise',
  'barbell-shrug',
  'barbell-curl',
  'dumbbell-biceps-curl',
  'preacher-curl',
  'lying-triceps-extension',
  'overhead-triceps-extension',
  'close-grip-bench-press',
  'barbell-squat',
  'dumbbell-squat',
  'lying-leg-curl',
  'seated-calf-raise',
  'dumbbell-step-up',
  'glute-bridge',
  'cable-crunch',
  'leg-raise',
  'side-plank',
];

describe('exercise catalog', () => {
  it('holds at least 52 exercises with unique ids', () => {
    expect(exerciseCatalog.size).toBeGreaterThanOrEqual(52);
    expect(new Set(exerciseSource.map((exercise) => exercise.id)).size).toBe(exerciseSource.length);
  });

  it('keeps the original twenty exercises exactly as released', () => {
    expect(ORIGINAL_IDS).toHaveLength(20);
    for (const original of originalExercises) {
      const current = exerciseCatalog.get(original.id);
      expect(current, original.id).toBeDefined();
      // Only fields that existed in the first release are compared; metadata was added later.
      const { id, name, cues, load, media } = current!;
      expect({ id, name, cues, load, media }, original.id).toEqual({
        id: original.id,
        name: original.name,
        cues: original.cues,
        load: original.load,
        media: original.media,
      });
    }
  });

  it('contains every approved addition', () => {
    for (const id of APPROVED_ADDITIONS) expect(exerciseCatalog.has(id), id).toBe(true);
  });

  it('classifies every exercise with known muscles and equipment', () => {
    for (const exercise of exerciseCatalog.values()) {
      expect(exercise.muscles.primary.length, exercise.id).toBeGreaterThan(0);
      for (const muscle of [...exercise.muscles.primary, ...exercise.muscles.secondary]) {
        expect(MUSCLE_IDS, exercise.id).toContain(muscle);
      }
      for (const item of exercise.equipment) expect(EQUIPMENT_IDS, exercise.id).toContain(item);
      expect(muscleGroupsOf(exercise).length, exercise.id).toBeGreaterThan(0);
    }
  });

  it('names every exercise in Hebrew and in English', () => {
    for (const { id, name } of exerciseCatalog.values()) {
      expect(name.he, id).toMatch(/[א-ת]/);
      expect(name.en, id).toMatch(/[A-Za-z]/);
      expect(name.en, id).not.toMatch(/[א-ת]/);
    }
  });

  it('gives every added exercise written guidance, and explains a missing drawing', () => {
    for (const id of APPROVED_ADDITIONS) {
      const exercise = exerciseCatalog.get(id)!;
      expect(exercise.cues.length, id).toBeGreaterThanOrEqual(2);
      for (const cue of exercise.cues) expect(cue, id).toMatch(/[א-ת]/);
    }
  });

  it('makes no medical or therapeutic claims in the guidance', () => {
    const forbidden = /מרפא|ריפוי|טיפול|כאב|פציעה|רפואי|מונע|מחלה/;
    for (const exercise of exerciseCatalog.values()) {
      for (const cue of exercise.cues) expect(cue, exercise.id).not.toMatch(forbidden);
    }
  });

  it('counts held exercises in seconds and the others in repetitions', () => {
    const held = [...exerciseCatalog.values()].filter(({ measure }) => measure === 'duration');
    expect(held.map(({ id }) => id).sort()).toEqual(['forearm-plank', 'side-plank']);
    for (const exercise of held) expect(exercise.load.mode, exercise.id).toBe('bodyweight');

    const [plank, press] = [exerciseCatalog.get('forearm-plank')!, exerciseCatalog.get('push-up')!];
    expect(isTargetCompatible(plank, { kind: 'duration', seconds: 30 })).toBe(true);
    expect(isTargetCompatible(plank, { kind: 'reps', min: 8, max: 12 })).toBe(false);
    expect(isTargetCompatible(press, { kind: 'reps', min: 8, max: 12 })).toBe(true);
    expect(isTargetCompatible(press, { kind: 'quality-reps' })).toBe(true);
    expect(isTargetCompatible(press, { kind: 'duration', seconds: 30 })).toBe(false);
  });

  it('has a drawing for every exercise except three that rely on text and the muscle map', () => {
    const without = [...exerciseCatalog.values()].filter(({ media }) => media === null);
    expect(without.map(({ id }) => id).sort()).toEqual([
      'face-pull',
      'hanging-leg-raise',
      'leg-press',
    ]);
    for (const exercise of without)
      expect(exercise.cues.length, exercise.id).toBeGreaterThanOrEqual(2);
  });

  it('says in Hebrew where a picture differs from the exercise', () => {
    for (const { id, media } of exerciseCatalog.values()) {
      if (media?.caveat) expect(media.caveat, id).toMatch(/^באיור/);
    }
  });

  it('shows every picture with an alternative text, and only local files', () => {
    for (const exercise of exerciseCatalog.values()) {
      for (const frame of exercise.media?.frames ?? []) {
        expect(frame.file, exercise.id).toMatch(/^[a-z0-9-]+\.(svg|gif)$/);
        expect(frame.alt.length, exercise.id).toBeGreaterThan(5);
      }
    }
  });
});

describe('catalog validation at runtime', () => {
  const sample = (): Record<string, unknown> =>
    structuredClone(exerciseSource[0]) as Record<string, unknown>;
  const invalid = (change: Record<string, unknown>) => () =>
    createExerciseCatalog([{ ...sample(), ...change }]);

  it('rejects an unknown muscle or equipment', () => {
    expect(invalid({ muscles: { primary: ['wings'], secondary: [] } })).toThrow('expected one of');
    expect(invalid({ equipment: ['jetpack'] })).toThrow('expected one of');
  });

  it('rejects an exercise without a primary muscle or with a muscle listed twice', () => {
    expect(invalid({ muscles: { primary: [], secondary: [] } })).toThrow('too few items');
    expect(invalid({ muscles: { primary: ['chest'], secondary: ['chest'] } })).toThrow(
      'more than once',
    );
    expect(invalid({ equipment: ['cable', 'cable'] })).toThrow('more than once');
  });

  it('rejects missing metadata and unknown properties', () => {
    const withoutMeasure = sample();
    delete withoutMeasure['measure'];
    expect(() => createExerciseCatalog([withoutMeasure])).toThrow('measure');
    expect(invalid({ difficulty: 3 })).toThrow('unknown');
    expect(invalid({ measure: 'distance' })).toThrow('expected one of');
  });
});
