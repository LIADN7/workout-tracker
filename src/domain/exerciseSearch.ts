import { muscleGroupsOf, type EquipmentId, type Exercise, type MuscleGroupId } from './exercise.ts';

export type ExerciseFilter = {
  /** Free text, Hebrew or English. Every word must occur in a name. */
  query: string;
  muscleGroup: MuscleGroupId | null;
  equipment: EquipmentId | null;
};

export const NO_FILTER: ExerciseFilter = { query: '', muscleGroup: null, equipment: null };

/**
 * Lower case, without Hebrew points, quotation marks, geresh and hyphens, so that `אל-ג'ים`,
 * `אלג׳ים` and `אלגים` find each other and `T-bar` finds `t bar`.
 */
export function normalizeSearchText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[֑-ׇ]/g, '')
    .replace(/["'`´׳״]/g, '')
    .replace(/[־\-_/.,;:()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const searchableName = (exercise: Exercise): string =>
  normalizeSearchText(`${exercise.name.he} ${exercise.name.en}`);

/**
 * Exercises that match every active criterion, in the order given. A text that occurs as it is
 * in a name wins (`t bar` finds the T-bar row, not every barbell exercise); otherwise every
 * word must occur somewhere in the name, in any order.
 */
export function filterExercises(exercises: Iterable<Exercise>, filter: ExerciseFilter): Exercise[] {
  const phrase = normalizeSearchText(filter.query);
  const words = phrase.split(' ').filter(Boolean);
  const inRegion = [...exercises].filter(
    (exercise) =>
      (filter.muscleGroup === null || muscleGroupsOf(exercise).includes(filter.muscleGroup)) &&
      (filter.equipment === null || exercise.equipment.includes(filter.equipment)),
  );
  if (words.length === 0) return inRegion;
  const exact = inRegion.filter((exercise) => searchableName(exercise).includes(phrase));
  if (exact.length > 0) return exact;
  return inRegion.filter((exercise) => {
    const name = searchableName(exercise);
    return words.every((word) => name.includes(word));
  });
}

/** Stable alphabetical order by the Hebrew name, for lists that the user scans. */
export const byHebrewName = (a: Exercise, b: Exercise): number =>
  a.name.he.localeCompare(b.name.he, 'he') || a.id.localeCompare(b.id);
