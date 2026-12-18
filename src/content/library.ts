import { createExerciseCatalog } from '../domain/exercise.ts';
import { createProgram, type WorkoutProgram } from '../domain/program.ts';
import { abcProgramSource } from './abcProgram.ts';
import { exerciseSource } from './exercises.ts';
import { abProgramSource, fullBodyAbcProgramSource, fullBodyProgramSource } from './templates.ts';

// Static content is validated once at startup like any other input, so a mistake in the catalog
// or a dangling exercise reference fails immediately instead of surfacing mid-workout.
export const exerciseCatalog = createExerciseCatalog(exerciseSource);
export const abcProgram = createProgram(abcProgramSource, exerciseCatalog);

export type BuiltInTemplate = {
  program: WorkoutProgram;
  /** One line for the template card. */
  summary: string;
};

/** The immutable templates, in the order they are shown. ABC is the default program. */
export const builtInTemplates: readonly BuiltInTemplate[] = [
  {
    program: abcProgram,
    summary: 'שלושה אימונים: דחיפה, משיכה ורגליים.',
  },
  {
    program: createProgram(abProgramSource, exerciseCatalog),
    summary: 'שני אימונים לסירוגין: פלג גוף עליון ופלג גוף תחתון עם בטן.',
  },
  {
    program: createProgram(fullBodyProgramSource, exerciseCatalog),
    summary: 'אימון אחד לכל הגוף, שאפשר לחזור עליו.',
  },
  {
    program: createProgram(fullBodyAbcProgramSource, exerciseCatalog),
    summary: 'שלושה אימוני גוף מלא שונים, בדגש אחר בכל אחד.',
  },
];

export const builtInPrograms: readonly WorkoutProgram[] = builtInTemplates.map(
  ({ program }) => program,
);

/** The program that is active until the user chooses another one. */
export const DEFAULT_PROGRAM_ID = abcProgram.id;
