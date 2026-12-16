import { createExerciseCatalog } from '../domain/exercise.ts';
import { createProgram } from '../domain/program.ts';
import { abcProgramSource } from './abcProgram.ts';
import { exerciseSource } from './exercises.ts';

// Static content is validated once at startup like any other input, so a mistake in the catalog
// or a dangling exercise reference fails immediately instead of surfacing mid-workout.
export const exerciseCatalog = createExerciseCatalog(exerciseSource);
export const abcProgram = createProgram(abcProgramSource, exerciseCatalog);
