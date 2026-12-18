import type { EquipmentId, MuscleGroupId, MuscleId } from '../../domain/exercise.ts';

// Hebrew names of the catalog classifications. Kept apart from the domain, which holds no text.

export const MUSCLE_LABEL: Record<MuscleId, string> = {
  chest: 'חזה',
  'front-delts': 'כתף קדמית',
  'side-delts': 'כתף אמצעית',
  'rear-delts': 'כתף אחורית',
  traps: 'טרפז',
  'upper-back': 'גב עליון',
  lats: 'גב רחב',
  'lower-back': 'גב תחתון',
  biceps: 'יד קדמית',
  triceps: 'יד אחורית',
  forearms: 'אמות',
  abs: 'בטן',
  obliques: 'בטן צידית',
  glutes: 'ישבן',
  quads: 'ארבע ראשי',
  hamstrings: 'אחורי הירך',
  adductors: 'פנים הירך',
  abductors: 'צד הירך',
  calves: 'שוקיים',
};

export const MUSCLE_GROUP_LABEL: Record<MuscleGroupId, string> = {
  chest: 'חזה',
  back: 'גב',
  shoulders: 'כתפיים',
  arms: 'ידיים',
  legs: 'רגליים',
  core: 'ליבה',
};

export const EQUIPMENT_LABEL: Record<EquipmentId, string> = {
  barbell: 'מוט',
  dumbbell: 'משקולות',
  machine: 'מכונה',
  cable: 'פולי',
  bodyweight: 'משקל גוף',
};

/** Muscles in reading order, as a comma separated Hebrew list. */
export const formatMuscles = (muscles: readonly MuscleId[]): string =>
  muscles.map((muscle) => MUSCLE_LABEL[muscle]).join(', ');
