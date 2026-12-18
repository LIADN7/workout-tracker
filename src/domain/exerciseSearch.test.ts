import { describe, expect, it } from 'vitest';
import { exerciseCatalog } from '../content/library.ts';
import { filterExercises, NO_FILTER, normalizeSearchText } from './exerciseSearch.ts';

const catalog = [...exerciseCatalog.values()];
const ids = (filter: Partial<typeof NO_FILTER>) =>
  filterExercises(catalog, { ...NO_FILTER, ...filter }).map((exercise) => exercise.id);

describe('exercise search', () => {
  it('returns everything without a filter and keeps the given order', () => {
    expect(ids({})).toEqual(catalog.map((exercise) => exercise.id));
  });

  it('finds exercises by Hebrew name, in any word order', () => {
    expect(ids({ query: 'פלאנק' })).toEqual(
      expect.arrayContaining(['forearm-plank', 'side-plank']),
    );
    expect(ids({ query: 'מוט סקוואט' })).toEqual(['barbell-squat']);
    expect(ids({ query: 'חזה  מוט' })).toEqual(['barbell-bench-press']);
  });

  it('finds exercises by English name, ignoring case and hyphens', () => {
    expect(ids({ query: 'T BAR' })).toEqual(['t-bar-row']);
    expect(ids({ query: 'face pull' })).toEqual(['face-pull']);
    expect(ids({ query: 'Close grip' })).toEqual(
      expect.arrayContaining(['close-grip-lat-pulldown', 'close-grip-bench-press']),
    );
  });

  it('ignores Hebrew points and the quote marks of acronyms and loan words', () => {
    expect(normalizeSearchText('פְּרִיצ׳ר')).toBe('פריצר');
    expect(ids({ query: 'פריצר' })).toEqual(['preacher-curl']);
    expect(ids({ query: "פריצ'ר" })).toEqual(['preacher-curl']);
  });

  it('filters by muscle region using the primary muscles only', () => {
    const chest = ids({ muscleGroup: 'chest' });
    expect(chest).toEqual(expect.arrayContaining(['barbell-bench-press', 'pec-deck-fly']));
    // Triceps are secondary in a bench press and primary in the close-grip variant.
    expect(ids({ muscleGroup: 'arms' })).toContain('close-grip-bench-press');
    expect(ids({ muscleGroup: 'arms' })).not.toContain('barbell-bench-press');
    expect(ids({ muscleGroup: 'core' })).toEqual(
      expect.arrayContaining(['cable-crunch', 'side-plank', 'weighted-crunch']),
    );
  });

  it('filters by equipment, including exercises with several', () => {
    expect(ids({ equipment: 'cable' })).toEqual(
      expect.arrayContaining(['cable-crossover', 'cable-crunch']),
    );
    expect(ids({ equipment: 'machine' })).toContain('t-bar-row');
    expect(ids({ equipment: 'barbell' })).toContain('t-bar-row');
    expect(ids({ equipment: 'bodyweight' })).toEqual(
      expect.arrayContaining(['push-up', 'side-plank']),
    );
  });

  it('combines the criteria and can come back empty', () => {
    expect(ids({ query: 'סקוואט', equipment: 'dumbbell' })).toEqual(['dumbbell-squat']);
    expect(ids({ query: 'סקוואט', muscleGroup: 'arms' })).toEqual([]);
    expect(ids({ query: 'xyz' })).toEqual([]);
  });

  it('gives every muscle region and every kind of equipment at least one exercise', () => {
    for (const muscleGroup of ['chest', 'back', 'shoulders', 'arms', 'legs', 'core'] as const) {
      expect(ids({ muscleGroup }).length, muscleGroup).toBeGreaterThan(3);
    }
    for (const equipment of ['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight'] as const) {
      expect(ids({ equipment }).length, equipment).toBeGreaterThan(3);
    }
  });
});
